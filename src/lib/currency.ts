/**
 * Converte qualquer formato (string banco "1.255,57", string antiga "1255.57", ou número)
 * em um float numérico seguro para cálculos.
 */
export const parseCurrencyToNumber = (val: string | number | undefined): number => {
  if (val === undefined || val === null || val === "") return 0;
  if (typeof val === "number") return isNaN(val) ? 0 : val;

  const str = String(val).trim();
  if (!str) return 0;

  if (str.includes(",")) {
    const digits = str.replace(/\D/g, "");
    if (!digits) return 0;
    return parseInt(digits, 10) / 100;
  }

  if (/^\d+(\.\d+)?$/.test(str)) {
    return parseFloat(str);
  }

  const digits = str.replace(/\D/g, "");
  if (!digits) return 0;
  return parseInt(digits, 10) / 100;
};

/**
 * Formata em tempo real no estilo aplicativo de banco ("1.255,57")
 */
export const handleBankInputFormat = (inputStr: string | number | undefined): string => {
  if (inputStr === undefined || inputStr === null || inputStr === "") return "";
  
  if (typeof inputStr === "number") {
    if (isNaN(inputStr) || inputStr === 0) return "";
    return new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(inputStr);
  }

  const str = String(inputStr).trim();
  if (!str) return "";

  if (/^\d+\.\d+$/.test(str) && !str.includes(",")) {
    const num = parseFloat(str);
    return new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  }

  const digits = str.replace(/\D/g, "");
  if (!digits) return "";
  const numValue = parseInt(digits, 10) / 100;
  return new Intl.NumberFormat("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numValue);
};
