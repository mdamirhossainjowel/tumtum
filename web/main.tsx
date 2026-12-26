import { createRoot, hydrateRoot } from "react-dom/client";
import { Home, Doc } from "./pages.tsx";
import { ChatPage } from "./Chat.tsx";
import { Admin } from "./Admin.tsx";
import { setupApp } from "./install.tsx";

try { const th = localStorage.getItem("sc_theme"); if (th) document.documentElement.dataset.theme = th; } catch { /* ignore */ }
setupApp();

const root = document.getElementById("root")!;
const page = location.pathname.replace(/^\/|\/$/g, "");
if (page === "chat") createRoot(root).render(<ChatPage />);
else if (page === "admin") createRoot(root).render(<Admin />);
else hydrateRoot(root, page ? <Doc name={page} /> : <Home />);
