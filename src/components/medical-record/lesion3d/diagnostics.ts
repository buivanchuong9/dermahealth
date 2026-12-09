/** Engineering details (pixels, mesh, model) are for developers, never for patients. */
export const diagnosticsEnabled = () => {
  try {
    return import.meta.env.DEV || window.localStorage.getItem("dh:diagnostics") === "1";
  } catch {
    return import.meta.env.DEV;
  }
};
