/**
 * Currency & Compensation Helper Utility
 * Converts USD compensation details into South African Rands (ZAR / R)
 * Baseline rate: 1 USD = 16.50 ZAR (1$ = R16.5)
 */

const USD_TO_ZAR = 16.5;

function formatNumber(num) {
  return Math.round(num).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

function convertUsdToZar(input) {
  if (!input) return 'Market Related (ZAR)';
  let str = String(input).trim();

  // Normalize market rate placeholders to explicit ZAR
  if (str.includes('Market Rate ZAR / USD') || str.includes('Market Rate ZAR') || str === 'Market Rate') {
    return 'Market Rate (ZAR)';
  }
  if (str.includes('Market Stipend / Official Salary') || str.includes('Official Graduate Salary / Market Stipend') || str.includes('Market Stipend / Standard Wage')) {
    return 'Market Stipend (ZAR)';
  }

  // Prevent double-converting if already converted
  if (str.includes('(~$')) {
    return str;
  }

  // If string doesn't contain USD or $, check if it has ZAR/R or generic
  if (!/\$|USD/i.test(str)) {
    return str;
  }

  // Replace ranges like $1,000-$1,500, $1,000 - $1,500, USD 1,000 to USD 1,500, $15 - $25/hr
  const rangeRegex = /(?:USD|\$)\s*([\d,]+(?:\.\d+)?)\s*(?:-|to)\s*(?:USD|\$)?\s*([\d,]+(?:\.\d+)?)/gi;
  let hasRangeMatch = false;

  str = str.replace(rangeRegex, (match, p1, p2) => {
    hasRangeMatch = true;
    const val1 = parseFloat(p1.replace(/,/g, ''));
    const val2 = parseFloat(p2.replace(/,/g, ''));
    if (isNaN(val1) || isNaN(val2)) return match;
    const zar1 = val1 * USD_TO_ZAR;
    const zar2 = val2 * USD_TO_ZAR;
    return `R${formatNumber(zar1)} - R${formatNumber(zar2)} (~$${p1}-$${p2})`;
  });

  // Replace single amounts like $1,000 or USD 1,000 or $15/hr if not part of range
  if (!hasRangeMatch) {
    const singleRegex = /(?:USD|\$)\s*([\d,]+(?:\.\d+)?)/gi;
    str = str.replace(singleRegex, (match, p1) => {
      const val = parseFloat(p1.replace(/,/g, ''));
      if (isNaN(val)) return match;
      const zar = val * USD_TO_ZAR;
      return `R${formatNumber(zar)} (~$${p1})`;
    });
  }

  return str;
}

module.exports = { convertUsdToZar, USD_TO_ZAR };
