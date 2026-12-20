export async function load(url, context, nextLoad) {
  if (/\.(png|jpe?g|webp|gif|svg|css)(\?.*)?$/i.test(url)) {
    return {
      format: "module",
      shortCircuit: true,
      source: `export default ${JSON.stringify(url)};`
    };
  }

  const result = await nextLoad(url, context);
  if (result.format === "module" && result.source) {
    const sourceText =
      typeof result.source === "string"
        ? result.source
        : Buffer.from(result.source).toString("utf8");

    if (sourceText.includes("import.meta.env")) {
      return {
        ...result,
        source: sourceText.replaceAll(
          "import.meta.env",
          '({ VITE_API_BASE_URL: "http://localhost:5000/api" })'
        )
      };
    }
  }
  return result;
}
