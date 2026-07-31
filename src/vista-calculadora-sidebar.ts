import { ItemView, WorkspaceLeaf } from "obsidian";
import { MotorCalculadora, AoSubstituirOrigem } from "./motor-calculadora";

export const TIPO_VISTA_CALCULADORA = "calculadora-sidebar";

export class VistaCalculadoraSidebar extends ItemView {
	private motor: MotorCalculadora | null = null;

	constructor(leaf: WorkspaceLeaf) {
		super(leaf);
	}

	getViewType(): string {
		return TIPO_VISTA_CALCULADORA;
	}

	getDisplayText(): string {
		return "Calculadora";
	}

	getIcon(): string {
		return "calculator";
	}

	async onOpen() {
		const container = this.containerEl.children[1] as HTMLElement;
		container.empty();
		this.motor = new MotorCalculadora(container);
		this.motor.renderizar();
	}

	async onClose() {
		this.motor?.destruir();
	}

	// Usado pelo popover "Enviar pra Calculadora" (seleção de número numa nota) em main.ts.
	definirValor(valor: number, aoSubstituirOrigem?: AoSubstituirOrigem): void {
		this.motor?.definirValor(valor, aoSubstituirOrigem);
	}
}
