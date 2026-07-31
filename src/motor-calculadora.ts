import { Notice } from "obsidian";

type Operador = "+" | "-" | "×" | "÷";

interface EstadoCalculadora {
	display: string;
	valorAnterior: number | null;
	operador: Operador | null;
	aguardandoNovoNumero: boolean;
	comErro: boolean;
}

const BOTOES_PERCENTUAL: number[] = [-30, -20, -10, 10, 20, 30];

// Substitui, na nota de onde o número veio, o texto original pelo resultado.
// Devolve true se conseguiu substituir; false se a origem não vale mais (nota fechada, texto editado).
export type AoSubstituirOrigem = (resultado: string) => boolean;

function estadoInicial(): EstadoCalculadora {
	return { display: "0", valorAnterior: null, operador: null, aguardandoNovoNumero: false, comErro: false };
}

// Arredonda pra evitar sujeira de ponto flutuante (0.1 + 0.2) e formata sem zeros à direita.
function formatarNumero(valor: number): string {
	if (!isFinite(valor)) return "Erro";
	const arredondado = Number(valor.toFixed(10));
	return arredondado.toString();
}

function aplicarOperador(a: number, b: number, operador: Operador): number {
	switch (operador) {
		case "+":
			return a + b;
		case "-":
			return a - b;
		case "×":
			return a * b;
		case "÷":
			return b === 0 ? NaN : a / b;
	}
}

export class MotorCalculadora {
	private estado: EstadoCalculadora = estadoInicial();
	private elDisplay!: HTMLInputElement;
	// Origem do número que veio de uma nota (via popover "Enviar pra Calculadora"). Fica pendente
	// até o clique no display substituir o texto lá, ou até a origem deixar de valer.
	private aoSubstituirOrigem: AoSubstituirOrigem | null = null;

	constructor(private container: HTMLElement) {}

	renderizar(): void {
		this.container.empty();
		this.container.addClass("calculadora-container");

		this.elDisplay = this.container.createEl("input", {
			type: "text",
			cls: "calculadora-display",
			attr: { inputmode: "decimal" },
		});
		this.elDisplay.addEventListener("keydown", (evento) => this.tratarTecla(evento));
		// Display é editável: dá pra clicar e digitar/colar o número direto, com cursor livre.
		// Aqui só sincronizamos o texto digitado de volta pro estado interno.
		this.elDisplay.addEventListener("input", () => this.sincronizarDoDisplay());
		// Clicar no display seleciona o valor inteiro: digitar substitui em vez de emendar no que já estava.
		this.elDisplay.addEventListener("focus", () => this.elDisplay.select());
		// Botão esquerdo no resultado copia e, se o número veio de uma nota, devolve o resultado
		// pra lá substituindo o texto original. Sem origem pendente, é só a cópia (Ctrl+C pronto).
		// Enquanto houver origem pendente, o clique é o gesto "peguei o resultado" e age.
		// Sem origem, clicar é só posicionar o cursor pra editar — nesse caso não copia nada,
		// senão qualquer clique de edição encheria a área de transferência sem ela pedir.
		this.elDisplay.addEventListener("click", () => {
			if (this.aoSubstituirOrigem) this.copiarESubstituir();
		});
		// Botão direito no resultado copia direto, sem menu — só dá Ctrl+V onde precisar colar.
		this.elDisplay.addEventListener("contextmenu", (evento) => {
			evento.preventDefault();
			this.copiarResultado();
		});

		const linhaPercentual = this.container.createDiv({ cls: "calculadora-grade calculadora-grade-percentual" });
		for (const p of BOTOES_PERCENTUAL) {
			const rotulo = `${p > 0 ? "+" : ""}${p}%`;
			this.criarBotao(linhaPercentual, rotulo, "calculadora-botao-percentual", () => this.aplicarPercentual(p));
		}

		const grade = this.container.createDiv({ cls: "calculadora-grade calculadora-grade-principal" });

		// Linha 1: operadores. Coluna da direita segue com ⌫, C e = (ordem pedida pela usuária).
		this.criarBotao(grade, "+", "calculadora-botao-operador", () => this.escolherOperador("+"));
		this.criarBotao(grade, "-", "calculadora-botao-operador", () => this.escolherOperador("-"));
		this.criarBotao(grade, "×", "calculadora-botao-operador", () => this.escolherOperador("×"));
		this.criarBotao(grade, "÷", "calculadora-botao-operador", () => this.escolherOperador("÷"));

		this.criarBotao(grade, "7", "calculadora-botao-numero", () => this.digitar("7"));
		this.criarBotao(grade, "8", "calculadora-botao-numero", () => this.digitar("8"));
		this.criarBotao(grade, "9", "calculadora-botao-numero", () => this.digitar("9"));
		this.criarBotao(grade, "⌫", "calculadora-botao-funcao", () => this.apagar());

		this.criarBotao(grade, "4", "calculadora-botao-numero", () => this.digitar("4"));
		this.criarBotao(grade, "5", "calculadora-botao-numero", () => this.digitar("5"));
		this.criarBotao(grade, "6", "calculadora-botao-numero", () => this.digitar("6"));
		this.criarBotao(grade, "C", "calculadora-botao-funcao", () => this.limpar());

		this.criarBotao(grade, "1", "calculadora-botao-numero", () => this.digitar("1"));
		this.criarBotao(grade, "2", "calculadora-botao-numero", () => this.digitar("2"));
		this.criarBotao(grade, "3", "calculadora-botao-numero", () => this.digitar("3"));
		this.criarBotao(grade, "=", "calculadora-botao-igual", () => this.calcularIgual());

		this.criarBotao(grade, "0", "calculadora-botao-numero calculadora-botao-zero", () => this.digitar("0"));
		this.criarBotao(grade, ".", "calculadora-botao-numero", () => this.digitarVirgula());

		this.atualizarDisplay();
		this.elDisplay.focus();
	}

	private criarBotao(pai: HTMLElement, rotulo: string, classe: string, aoClicar: () => void): HTMLElement {
		const botao = pai.createEl("button", { text: rotulo, cls: `calculadora-botao ${classe}` });
		// Devolve o foco pro display depois do clique, senão o teclado para de funcionar após usar um botão.
		// Cursor vai pro fim (e não selecionado como no clique direto), pra continuar digitando no valor.
		botao.addEventListener("click", () => {
			aoClicar();
			this.elDisplay.focus();
			const fim = this.elDisplay.value.length;
			this.elDisplay.setSelectionRange(fim, fim);
		});
		return botao;
	}

	// Dígitos, vírgula, Backspace e Delete ficam por conta do próprio <input> (edição livre, com cursor):
	// o listener de "input" sincroniza o texto de volta pro estado. Aqui tratamos só o que não é texto —
	// operadores, "=" e Escape — porque esses viram ação da calculadora, não caractere no campo.
	private tratarTecla(evento: KeyboardEvent): void {
		const tecla = evento.key;
		// Display zerado + dígito digitado = o "0" é substituído, não emendado (não vira "50" nem "05").
		// Feito aqui porque o "0" pode estar de qualquer lado do cursor; filtrar depois não daria conta.
		if (/^[0-9]$/.test(tecla) && this.elDisplay.value === "0" && !evento.ctrlKey && !evento.metaKey) {
			this.estado.display = tecla;
			this.estado.aguardandoNovoNumero = false;
			this.estado.comErro = false;
			this.atualizarDisplay();
			this.elDisplay.setSelectionRange(1, 1);
			evento.preventDefault();
			return;
		}
		if (tecla === "+") {
			this.escolherOperador("+");
		} else if (tecla === "-") {
			this.escolherOperador("-");
		} else if (tecla === "*" || tecla === "x" || tecla === "X") {
			this.escolherOperador("×");
		} else if (tecla === "/") {
			this.escolherOperador("÷");
		} else if (tecla === "Enter" || tecla === "=") {
			this.calcularIgual();
		} else if (tecla === "Escape") {
			this.limpar();
		} else {
			return;
		}
		evento.preventDefault();
	}

	// Lê o que foi digitado/colado no campo e devolve pro estado interno. Aceita vírgula ou ponto e
	// descarta qualquer outro caractere, mantendo o cursor onde estava (senão pula pro fim a cada tecla).
	private sincronizarDoDisplay(): void {
		const cursor = this.elDisplay.selectionStart ?? this.elDisplay.value.length;
		const bruto = this.elDisplay.value;

		let limpo = "";
		let jaTemSeparador = false;
		for (const char of bruto) {
			if (/[0-9]/.test(char)) {
				limpo += char;
			} else if ((char === "," || char === ".") && !jaTemSeparador) {
				limpo += ".";
				jaTemSeparador = true;
			} else if (char === "-" && limpo.length === 0) {
				limpo += "-";
			}
		}

		// Zeros à esquerda que sobrarem (ex.: colar "007") caem aqui; o "0" inicial digitado
		// por cima já foi tratado no keydown. "0,5" e o "0" sozinho continuam intactos.
		limpo = limpo.replace(/^(-?)0+(?=[0-9])/, "$1");

		const removidos = bruto.length - limpo.length;
		this.estado.display = limpo === "" || limpo === "-" ? "0" : limpo;
		this.estado.aguardandoNovoNumero = false;
		this.estado.comErro = false;

		this.atualizarDisplay();
		// Se nada foi filtrado, o cursor fica onde estava; senão recua o tanto que sumiu.
		const novaPosicao = Math.max(0, Math.min(cursor - removidos, this.elDisplay.value.length));
		this.elDisplay.setSelectionRange(novaPosicao, novaPosicao);
	}

	private atualizarDisplay(): void {
		// Estado interno guarda "." (pra parseFloat funcionar); exibição troca por "," (padrão BR).
		this.elDisplay.value = this.estado.display.replace(".", ",");
		this.elDisplay.toggleClass("calculadora-display-erro", this.estado.comErro);
	}

	private digitar(d: string): void {
		if (this.estado.comErro) this.estado = estadoInicial();
		if (this.estado.aguardandoNovoNumero) {
			this.estado.display = d;
			this.estado.aguardandoNovoNumero = false;
		} else {
			this.estado.display = this.estado.display === "0" ? d : this.estado.display + d;
		}
		this.atualizarDisplay();
	}

	private digitarVirgula(): void {
		if (this.estado.comErro) this.estado = estadoInicial();
		if (this.estado.aguardandoNovoNumero) {
			this.estado.display = "0.";
			this.estado.aguardandoNovoNumero = false;
		} else if (!this.estado.display.includes(".")) {
			this.estado.display += ".";
		}
		this.atualizarDisplay();
	}

	private apagar(): void {
		if (this.estado.comErro) {
			this.estado = estadoInicial();
		} else if (this.estado.display.length > 1) {
			this.estado.display = this.estado.display.slice(0, -1);
		} else {
			this.estado.display = "0";
		}
		this.atualizarDisplay();
	}

	// C zera tudo, inclusive o vínculo com a nota de origem: começou conta nova do zero,
	// o número de lá não tem mais relação com o que está no display.
	private limpar(): void {
		this.estado = estadoInicial();
		this.aoSubstituirOrigem = null;
		this.marcarOrigemPendente();
		this.atualizarDisplay();
	}

	private escolherOperador(operador: Operador): void {
		if (this.estado.comErro) return;
		const atual = parseFloat(this.estado.display);
		if (this.estado.operador !== null && !this.estado.aguardandoNovoNumero) {
			const resultado = aplicarOperador(this.estado.valorAnterior ?? 0, atual, this.estado.operador);
			this.estado.valorAnterior = resultado;
			this.estado.display = formatarNumero(resultado);
			this.estado.comErro = !isFinite(resultado);
		} else {
			this.estado.valorAnterior = atual;
		}
		this.estado.operador = operador;
		this.estado.aguardandoNovoNumero = true;
		this.atualizarDisplay();
	}

	private calcularIgual(): void {
		if (this.estado.comErro) return;
		if (this.estado.operador === null || this.estado.valorAnterior === null) return;
		const atual = parseFloat(this.estado.display);
		const resultado = aplicarOperador(this.estado.valorAnterior, atual, this.estado.operador);
		this.estado.display = formatarNumero(resultado);
		this.estado.comErro = !isFinite(resultado);
		this.estado.valorAnterior = null;
		this.estado.operador = null;
		this.estado.aguardandoNovoNumero = true;
		this.atualizarDisplay();
	}

	// Chamado de fora (popover "Enviar pra Calculadora" de um número selecionado numa nota).
	// Mesma lógica do percentual: substitui só o valor exibido, sem mexer numa conta em andamento.
	// `aoSubstituirOrigem` (quando vem) fica guardado pro clique no display devolver o resultado
	// pra nota de onde o número saiu.
	definirValor(valor: number, aoSubstituirOrigem?: AoSubstituirOrigem): void {
		if (this.estado.comErro) this.estado = estadoInicial();
		this.estado.display = formatarNumero(valor);
		this.estado.aguardandoNovoNumero = false;
		this.aoSubstituirOrigem = aoSubstituirOrigem ?? null;
		this.marcarOrigemPendente();
		this.atualizarDisplay();
		this.elDisplay.focus();
	}

	// Aplica o percentual direto sobre o valor exibido (ex.: 1000 + botão "+20%" = 1200).
	// Não mexe em operador/valorAnterior pendentes, então dá pra continuar uma conta em andamento.
	// Regra de orçamento: o resultado sempre arredonda pro múltiplo de 0,50 mais próximo,
	// então termina sempre em ,00 ou ,50 (ex.: 1033.33 -> 1033.50; 1187.10 -> 1187.00).
	private aplicarPercentual(percentual: number): void {
		if (this.estado.comErro) this.estado = estadoInicial();
		const atual = parseFloat(this.estado.display);
		const bruto = atual * (1 + percentual / 100);
		const arredondado = Math.round(bruto * 2) / 2;
		this.estado.display = arredondado.toFixed(2);
		this.estado.aguardandoNovoNumero = false;
		this.atualizarDisplay();
	}

	private copiarResultado(): void {
		if (this.estado.comErro) return;
		const texto = this.estado.display.replace(".", ",");
		navigator.clipboard.writeText(texto).then(() => new Notice(`Copiado: ${texto}`, 1500));
	}

	// Clique esquerdo no display com um número vindo de nota: copia e devolve o resultado pra lá,
	// no lugar do texto original. A origem é de uso único — depois de substituir, o que está na nota
	// já é o resultado, e substituir de novo não faria sentido. Se a origem não valer mais
	// (nota fechada ou editada), a cópia acontece do mesmo jeito e o aviso diz só "Copiado".
	private copiarESubstituir(): void {
		if (this.estado.comErro || !this.aoSubstituirOrigem) return;
		const texto = this.estado.display.replace(".", ",");
		const substituiu = this.aoSubstituirOrigem(texto);
		this.aoSubstituirOrigem = null;
		this.marcarOrigemPendente();
		navigator.clipboard.writeText(texto).then(() => {
			new Notice(substituiu ? `Substituído na nota: ${texto}` : `Copiado: ${texto}`, 1500);
		});
	}

	// Sinaliza no display que existe um número vindo de nota esperando o clique pra ser substituído.
	private marcarOrigemPendente(): void {
		this.elDisplay.toggleClass("calculadora-display-com-origem", this.aoSubstituirOrigem !== null);
	}

	destruir(): void {
		// Sem listeners externos (timers, eventos do app) pra limpar — os botões somem com o container.
	}
}
