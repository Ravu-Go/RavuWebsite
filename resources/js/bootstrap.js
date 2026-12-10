import axios from 'axios';
import { installCloudflareSpaInterceptor } from './cloudflare-spa-adapter';

window.axios = axios;

window.axios.defaults.headers.common['X-Requested-With'] = 'XMLHttpRequest';

installCloudflareSpaInterceptor();

// Only server responses extend the idle deadline; rendering the warning never renews it.
window.axios.interceptors.response.use((response) => {
    const seconds = Number(response.headers['x-session-expires-in']);
    if (seconds > 0) window.dispatchEvent(new CustomEvent('partner-session-active', { detail: seconds }));
    return response;
});
