// Formato pt-BR: ponto separa milhar, vírgula é decimal (ex.: "1.234,56").
const REGEX_PTBR = /^-?\d{1,3}(\.\d{3})*(,\d+)?$/;
// Formato en-US: vírgula separa milhar, ponto é decimal (ex.: "1,234.56").
const REGEX_US = /^-?\d{1,3}(,\d{3})*(\.\d+)?$/;
// Sem separador de milhar, só um separador decimal (. ou ,).
const REGEX_SIMPLES = /^-?\d+([.,]\d+)?$/;

// Único símbolo tolerado: o "R$" do começo (aceita "R$500", "R$ 500", "R 500"), que é removido
// antes da validação. O resto do texto tem que ser só dígitos, ponto, vírgula e o sinal de menos.
const REGEX_PREFIXO_REAL = /^r\$?\s*/i;
// Qualquer letra ou outro símbolo (%, espaço no meio) reprova a seleção inteira — é o que impede
// o popover de aparecer em "custou 500 reais".
const REGEX_SO_NUMERICO = /^[\d,.-]+$/;

// Extrai um número de um texto selecionado (aceita "1234", "1.234,56", "-10.5", "R$ 1.234,56").
// Retorna null quando a seleção não é composta só de dígitos, ponto e vírgula (fora o "R$") —
// frases, múltiplos números, outras moedas ou texto vazio não viram número.
export function extrairNumeroDaSelecao(textoBruto: string): number | null {
	const limpo = textoBruto.trim().replace(REGEX_PREFIXO_REAL, "");
	if (!limpo) return null;
	if (!REGEX_SO_NUMERICO.test(limpo)) return null;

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
