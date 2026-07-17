import { Plugin, WorkspaceLeaf } from "obsidian";
import { VistaCalculadoraSidebar, TIPO_VISTA_CALCULADORA } from "./vista-calculadora-sidebar";
import { PopoverEnviarCalculadora } from "./popover-enviar-calculadora";
import { extrairNumeroDaSelecao } from "./numero-selecionado";

export default class CalculadoraPlugin extends Plugin {
	private popover!: PopoverEnviarCalculadora;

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

		this.popover.mostrar(valor, range.getBoundingClientRect());
	}

	// Evita mostrar "Enviar pra Calculadora" pra uma seleção dentro do próprio display da calculadora.
	private dentroDaCalculadora(no: Node): boolean {
		const elemento = no instanceof Element ? no : no.parentElement;
		return !!elemento?.closest(".calculadora-container");
	}

	private async enviarParaCalculadora(valor: number): Promise<void> {
		const leaf = await this.ativarVista();
		const vista = leaf?.view;
		if (vista instanceof VistaCalculadoraSidebar) {
			vista.definirValor(valor);
		}
	}
}
