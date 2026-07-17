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

	constructor(private container: HTMLElement) {}

	renderizar(): void {
		this.container.empty();
		this.container.addClass("calculadora-container");

		this.elDisplay = this.container.createEl("input", {
			type: "text",
			cls: "calculadora-display",
			attr: { readonly: "true", inputmode: "none" },
		});
		this.elDisplay.addEventListener("keydown", (evento) => this.tratarTecla(evento));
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

		this.criarBotao(grade, "C", "calculadora-botao-funcao", () => this.limpar());
		this.criarBotao(grade, "⌫", "calculadora-botao-funcao", () => this.apagar());
		this.criarBotao(grade, "÷", "calculadora-botao-operador", () => this.escolherOperador("÷"));
		this.criarBotao(grade, "×", "calculadora-botao-operador", () => this.escolherOperador("×"));

		this.criarBotao(grade, "7", "calculadora-botao-numero", () => this.digitar("7"));
		this.criarBotao(grade, "8", "calculadora-botao-numero", () => this.digitar("8"));
		this.criarBotao(grade, "9", "calculadora-botao-numero", () => this.digitar("9"));
		this.criarBotao(grade, "-", "calculadora-botao-operador", () => this.escolherOperador("-"));

		this.criarBotao(grade, "4", "calculadora-botao-numero", () => this.digitar("4"));
		this.criarBotao(grade, "5", "calculadora-botao-numero", () => this.digitar("5"));
		this.criarBotao(grade, "6", "calculadora-botao-numero", () => this.digitar("6"));
		this.criarBotao(grade, "+", "calculadora-botao-operador", () => this.escolherOperador("+"));

		this.criarBotao(grade, "1", "calculadora-botao-numero", () => this.digitar("1"));
		this.criarBotao(grade, "2", "calculadora-botao-numero", () => this.digitar("2"));
		this.criarBotao(grade, "3", "calculadora-botao-numero", () => this.digitar("3"));
		const botaoIgual = this.criarBotao(grade, "=", "calculadora-botao-igual", () => this.calcularIgual());
		botaoIgual.addClass("calculadora-botao-igual-span");

		this.criarBotao(grade, "0", "calculadora-botao-numero calculadora-botao-zero", () => this.digitar("0"));
		this.criarBotao(grade, ".", "calculadora-botao-numero", () => this.digitarVirgula());

		this.atualizarDisplay();
		this.elDisplay.focus();
	}

	private criarBotao(pai: HTMLElement, rotulo: string, classe: string, aoClicar: () => void): HTMLElement {
		const botao = pai.createEl("button", { text: rotulo, cls: `calculadora-botao ${classe}` });
		// Devolve o foco pro display depois do clique, senão o teclado para de funcionar após usar um botão.
		botao.addEventListener("click", () => {
			aoClicar();
			this.elDisplay.focus();
		});
		return botao;
	}

	// Mapeia o teclado físico pras mesmas ações dos botões. O display é um <input readonly> só
	// pra isso: com foco nele, o Obsidian trata como campo de texto e não rouba a tecla pra atalhos globais.
	private tratarTecla(evento: KeyboardEvent): void {
		const tecla = evento.key;
		if (/^[0-9]$/.test(tecla)) {
			this.digitar(tecla);
		} else if (tecla === "." || tecla === ",") {
			this.digitarVirgula();
		} else if (tecla === "+") {
			this.escolherOperador("+");
		} else if (tecla === "-") {
			this.escolherOperador("-");
		} else if (tecla === "*" || tecla === "x" || tecla === "X") {
			this.escolherOperador("×");
		} else if (tecla === "/") {
			this.escolherOperador("÷");
		} else if (tecla === "Enter" || tecla === "=") {
			this.calcularIgual();
		} else if (tecla === "Backspace") {
			this.apagar();
		} else if (tecla === "Escape" || tecla === "Delete") {
			this.limpar();
		} else {
			return;
		}
		evento.preventDefault();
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

	private limpar(): void {
		this.estado = estadoInicial();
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
	definirValor(valor: number): void {
		if (this.estado.comErro) this.estado = estadoInicial();
		this.estado.display = formatarNumero(valor);
		this.estado.aguardandoNovoNumero = false;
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

	destruir(): void {
		// Sem listeners externos (timers, eventos do app) pra limpar — os botões somem com o container.
	}
}
