// Product name used in every UI string ({{brandName}}). Set NEXT_PUBLIC_APP_NAME at build time.
const brandName = process.env.NEXT_PUBLIC_APP_NAME || "Scheduler";

module.exports = {
  brandName,
  brandInterpolation: { defaultVariables: { brandName } },
};
