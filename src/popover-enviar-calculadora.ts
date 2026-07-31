export type AoEnviarValor = (valor: number) => void;

// Avisozinho flutuante ("Enviar pra Calculadora") que aparece perto de um número selecionado
// em qualquer nota. Um único elemento reaproveitado, escondido por padrão (display:none).
export class PopoverEnviarCalculadora {
	private el: HTMLElement;
	private valorAtual: number | null = null;

	constructor(aoEnviar: AoEnviarValor) {
		this.el = document.body.createDiv({ cls: "calculadora-popover-enviar" });
		this.el.setText("Enviar pra Calculadora");

		// mousedown (não click) + preventDefault: dispara antes que o navegador colapse a seleção
		// de texto ao registrar o clique, e evita que o foco "roube" da nota de forma abrupta.
		this.el.addEventListener("mousedown", (evento) => {
			evento.preventDefault();
			if (this.valorAtual !== null) aoEnviar(this.valorAtual);
			this.esconder();
		});

		this.esconder();
	}

	mostrar(valor: number, rect: DOMRect): void {
		this.valorAtual = valor;
		this.el.style.display = "block";

		// Abaixo da seleção: acima é onde o Obsidian abre a própria toolbar de seleção de texto,
		// e os dois se sobrepunham. Se não couber embaixo (seleção no rodapé da janela), volta pra cima.
		const abaixo = rect.bottom + 6;
		const top = abaixo + this.el.offsetHeight <= window.innerHeight - 4
			? abaixo
			: rect.top - this.el.offsetHeight - 6;
		const left = rect.left + rect.width / 2 - this.el.offsetWidth / 2;
		this.el.style.top = `${Math.max(4, top)}px`;
		this.el.style.left = `${Math.max(4, left)}px`;
	}

	esconder(): void {
		this.valorAtual = null;
		this.el.style.display = "none";
	}

	destruir(): void {
		this.el.remove();
	}
}
