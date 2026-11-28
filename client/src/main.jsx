import { createRoot } from "react-dom/client"
import "@fontsource-variable/archivo/wdth.css"
import "./base.css"
import "./landing.css"
import "./app.css"
import "./charo.css"
import { StoreProvider } from "./store"
import App from "./App"

createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>)
