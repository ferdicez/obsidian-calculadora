import { Editor, MarkdownView, Plugin, WorkspaceLeaf, EditorPosition } from "obsidian";
import { VistaCalculadoraSidebar, TIPO_VISTA_CALCULADORA } from "./vista-calculadora-sidebar";
import { PopoverEnviarCalculadora } from "./popover-enviar-calculadora";
import { extrairNumeroDaSelecao } from "./numero-selecionado";

// De onde veio o número enviado pra calculadora, pra poder devolver o resultado no lugar dele.
// Guarda o texto original junto: se a nota mudou entre o envio e o clique, as posições já não
// apontam pro mesmo trecho e a substituição é abortada em vez de escrever no lugar errado.
interface OrigemDoNumero {
	editor: Editor;
	de: EditorPosition;
	ate: EditorPosition;
	textoOriginal: string;
}

export default class CalculadoraPlugin extends Plugin {
	private popover!: PopoverEnviarCalculadora;
	private origemPendente: OrigemDoNumero | null = null;

	async onload() {
		this.registerView(TIPO_VISTA_CALCULADORA, (leaf) => new VistaCalculadoraSidebar(leaf));

		this.addRibbonIcon("calculator", "Abrir calculadora", () => {
			this.ativarVista();
		});

		this.addCommand({
			id: "abrir-calculadora",
			name: "Abrir calculadora",
			callback: () => this.ativarVista(),
		});

		this.popover = new PopoverEnviarCalculadora((valor) => this.enviarParaCalculadora(valor));

		// mouseup/keyup (não selectionchange contínuo) pra só reagir quando a seleção "se assenta"
		// — arrastar o mouse dispara selectionchange várias vezes por segundo, sem necessidade aqui.
		this.registerDomEvent(document, "mouseup", () => this.tratarSelecao());
		this.registerDomEvent(document, "keyup", () => this.tratarSelecao());
		// Rolar a nota move o texto selecionado sem mexer na seleção em si — sem isso o popover
		// ficaria "flutuando" longe do texto. capture:true pra pegar scroll de containers internos.
		this.registerDomEvent(document, "scroll", () => this.popover.esconder(), true);
	}

	onunload() {
		this.app.workspace.detachLeavesOfType(TIPO_VISTA_CALCULADORA);
		this.popover?.destruir();
	}

	private async ativarVista(): Promise<WorkspaceLeaf | null> {
		const { workspace } = this.app;
		let leaf: WorkspaceLeaf | null = null;
		const folhasExistentes = workspace.getLeavesOfType(TIPO_VISTA_CALCULADORA);

		if (folhasExistentes.length > 0) {
			leaf = folhasExistentes[0];
		} else {
			leaf = workspace.getRightLeaf(false);
			await leaf?.setViewState({ type: TIPO_VISTA_CALCULADORA, active: true });
		}

		if (leaf) workspace.revealLeaf(leaf);
		return leaf;
	}

	private tratarSelecao(): void {
		const selecao = window.getSelection();
		if (!selecao || selecao.isCollapsed || selecao.rangeCount === 0) {
			this.popover.esconder();
			return;
		}

		const range = selecao.getRangeAt(0);
		if (this.dentroDaCalculadora(range.commonAncestorContainer)) {
			this.popover.esconder();
			return;
		}

		const valor = extrairNumeroDaSelecao(selecao.toString());
		if (valor === null) {
			this.popover.esconder();
			return;
		}

		this.origemPendente = this.capturarOrigem();
		this.popover.mostrar(valor, range.getBoundingClientRect());
	}

	// Só dá pra devolver o resultado quando a seleção está num editor em modo de edição
	// (no modo leitura não existe Editor pra escrever). Sem isso, o clique no display só copia.
	private capturarOrigem(): OrigemDoNumero | null {
		const vista = this.app.workspace.getActiveViewOfType(MarkdownView);
		const editor = vista?.editor;
		if (!editor || !editor.somethingSelected()) return null;

		const de = editor.getCursor("from");
		const ate = editor.getCursor("to");
		return { editor, de, ate, textoOriginal: editor.getRange(de, ate) };
	}

	// Evita mostrar "Enviar pra Calculadora" pra uma seleção dentro do próprio display da calculadora.
	private dentroDaCalculadora(no: Node): boolean {
		const elemento = no instanceof Element ? no : no.parentElement;
		return !!elemento?.closest(".calculadora-container");
	}

	private async enviarParaCalculadora(valor: number): Promise<void> {
		// Guardado antes do await: abrir a calculadora tira o foco da nota e o popover se esconde,
		// então a origem capturada na seleção precisa ser lida agora.
		const origem = this.origemPendente;
		this.origemPendente = null;

		const leaf = await this.ativarVista();
		const vista = leaf?.view;
		if (vista instanceof VistaCalculadoraSidebar) {
			vista.definirValor(valor, origem ? (resultado) => this.substituirNaOrigem(origem, resultado) : undefined);
		}
	}

	// Escreve o resultado no lugar do número original. Confere antes se o trecho ainda é o texto
	// que foi enviado — se a nota mudou nesse meio-tempo, desiste (o clique vira só cópia).
	private substituirNaOrigem(origem: OrigemDoNumero, resultado: string): boolean {
		const { editor, de, ate, textoOriginal } = origem;
		try {
			if (editor.getRange(de, ate) !== textoOriginal) return false;
			editor.replaceRange(resultado, de, ate);
			return true;
		} catch {
			// Editor já descartado (nota ou aba fechada desde o envio).
			return false;
		}
	}
}
