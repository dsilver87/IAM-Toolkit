// Download file names. Saviynt rejects brackets and other odd characters in upload file names (e.g. the "users (1).csv" a browser gives a repeat download).
export const safeName = (n, fallback = "saviynt") =>
  String(n ?? "").replace(/\.csv$/i, "").replace(/[()\[\]{}]/g, "").replace(/[^A-Za-z0-9._-]+/g, "-").replace(/-{2,}/g, "-").replace(/^[-.]+|[-.]+$/g, "") || fallback;

// The name to download as: what the user typed (cleaned up, .csv added), or the generated one when the box is blank.
export const resolveFileName = (custom, generated) => {
  const c = String(custom ?? "").trim();
  return c ? safeName(c, safeName(generated)) + ".csv" : safeName(generated) + ".csv";
};

// Several files from one name: name-1-of-3.csv
export const numberedFileNames = (custom, generated, count) => {
  const base = resolveFileName(custom, generated).replace(/\.csv$/, "");
  return Array.from({ length: count }, (_, i) => `${base}${count > 1 ? `-${i + 1}-of-${count}` : ""}.csv`);
};

export const dateStamp = (d = new Date()) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
