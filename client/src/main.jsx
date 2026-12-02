// FILE: client/src/main.jsx
// PURPOSE: the starting point of the website. The browser runs this file first (index.html loads it).

// createRoot connects React (the tool that builds our pages) to a real box on the web page
import { createRoot } from "react-dom/client"
// the Archivo font (installed with the project, so it doesn't need to be downloaded from a font website)
import "@fontsource-variable/archivo/wdth.css"
// the style files (CSS): base (colours, buttons, forms), landing (home and login pages), app (the logged-in pages)
import "./base.css"
import "./landing.css"
import "./app.css"
// StoreProvider holds all the app's data and shares it with every page (see store.jsx)
import { StoreProvider } from "./store"
// App decides which page to show (see App.jsx)
import App from "./App"

// find <div id="root"> in index.html and draw the app inside it, wrapped in the data store
createRoot(document.getElementById('root')).render(<StoreProvider><App /></StoreProvider>)
