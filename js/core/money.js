// Money is stored as integer paisa (Rs 1 = 100 paisa). The UI accepts whole rupees only.

const rupeeFormat = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 0 });

/** "2,000" or 2000 → 200000. Throws RangeError for decimals, negatives or non-numbers. */
export function toPaisa(rupees) {
  const s = String(rupees ?? '').trim().replace(/,/g, '');
  if (!/^\d+$/.test(s)) throw new RangeError('Enter a whole number of rupees.');
  return Number(s) * 100;
}

export const toRupees = (paisa) => paisa / 100;

export const formatRs = (paisa) => `Rs ${rupeeFormat.format(Math.round(paisa / 100))}`;
