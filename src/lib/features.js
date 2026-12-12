// Features that need the PU server endpoints (profile edit, password/change,
// sessions, delete account, tutorial progress). They stay off until those routes
// are deployed behind API Gateway and the site is built with VITE_PU_API=true.
// Why a flag and not a probe: the gateway answers an unknown route with a 403 that
// carries no CORS headers, so the browser reports a network error ("Failed to
// fetch") that can't be told apart from being offline.
export const PU_API = import.meta.env.VITE_PU_API === "true";
