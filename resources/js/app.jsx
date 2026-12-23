import './bootstrap.js';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '../css/app.css';
import { createRoot } from 'react-dom/client';
import { createInertiaApp, router } from '@inertiajs/react';
import toast, { Toaster } from 'react-hot-toast';
import { ensureInitialInertiaPage } from './cloudflare-spa-adapter';

// Ensure initial #app[data-page] is hydrated when running on static Cloudflare Pages
ensureInitialInertiaPage();

// Lazy-load each page so only the code for the current page is fetched.
// Inertia shows a spinner instantly and streams the page chunk in.
const pages = import.meta.glob('./Pages/**/*.jsx');

// A web server refuses uploads over its size limit with its own "413" page; PHP itself, when it
// shows errors (local development), answers with a "POST Content-Length ... exceeds the limit"
// warning instead. Show a plain message rather than either page, for every upload on the site.
const tooLarge = (response) =>
  response?.status === 413 || /POST Content-Length of \d+ bytes exceeds the limit/.test(String(response?.data ?? ''));

router.on('invalid', (event) => {
  if (tooLarge(event.detail.response)) {
    event.preventDefault();
    toast.error('This file exceeds the maximum upload size. Choose a smaller file.');
  }
});

createInertiaApp({
  title: (title) => title || 'RAVU',
  resolve: (name) => {
    const lazyPage = pages[`./Pages/${name}.jsx`];
    if (!lazyPage) {
      throw new Error(`Page not found: ./Pages/${name}.jsx`);
    }
    return lazyPage();
  },
  setup({ el, App, props }) {
    createRoot(el).render(
      <>
        <App {...props} />
        <Toaster position="top-right" />
      </>
    );
  },
  progress: { color: '#040D35', showSpinner: true },
});
