import type { FunctionDirective } from "vue";

type NumericValue = number | bigint | null | undefined;

const formatter = new Intl.NumberFormat("en-US");

export const formatNumber = (value: NumericValue): string =>
  value === null || value === undefined ? "—" : formatter.format(value);

export const numberFormat: FunctionDirective<HTMLElement, NumericValue> = (element, { value }) => {
  element.textContent = formatNumber(value);
};
