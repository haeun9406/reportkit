export function formatNumberLike(value: string | null | undefined) {
  if (!value) {
    return "-";
  }

  const normalized = value.replace(/,/g, "");
  const numeric = Number(normalized);

  if (Number.isNaN(numeric)) {
    return value;
  }

  return new Intl.NumberFormat("ko-KR").format(numeric);
}

export function formatReportCode(reportCode: string) {
  switch (reportCode) {
    case "11011":
      return "사업보고서";
    case "11012":
      return "반기보고서";
    case "11013":
      return "1분기보고서";
    case "11014":
      return "3분기보고서";
    default:
      return reportCode;
  }
}
