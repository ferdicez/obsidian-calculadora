// Formato pt-BR: ponto separa milhar, vírgula é decimal (ex.: "1.234,56").
const REGEX_PTBR = /^-?\d{1,3}(\.\d{3})*(,\d+)?$/;
// Formato en-US: vírgula separa milhar, ponto é decimal (ex.: "1,234.56").
const REGEX_US = /^-?\d{1,3}(,\d{3})*(\.\d+)?$/;
// Sem separador de milhar, só um separador decimal (. ou ,).
const REGEX_SIMPLES = /^-?\d+([.,]\d+)?$/;

// Extrai um número de um texto selecionado livremente (aceita "R$ 1.234,56", "1234", "-10.5" etc.).
// Retorna null quando o texto não é claramente UM número (frases, múltiplos números, texto vazio).
export function extrairNumeroDaSelecao(textoBruto: string): number | null {
	const texto = textoBruto.trim();
	if (!texto) return null;

	// Mantém só dígitos, ponto, vírgula e sinal — descarta símbolo de moeda, %, espaços etc.
	const limpo = texto.replace(/[^\d,.-]/g, "");
	if (!limpo) return null;

	let normalizado: string | null = null;
	if (REGEX_PTBR.test(limpo)) {
		normalizado = limpo.replace(/\./g, "").replace(",", ".");
	} else if (REGEX_US.test(limpo)) {
		normalizado = limpo.replace(/,/g, "");
	} else if (REGEX_SIMPLES.test(limpo)) {
		normalizado = limpo.replace(",", ".");
	}
	if (normalizado === null) return null;

	const valor = parseFloat(normalizado);
	return isFinite(valor) ? valor : null;
}
