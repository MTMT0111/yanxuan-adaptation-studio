import { createZhihuOAuth } from '../zhihu-oauth-server.mjs';

const handle = createZhihuOAuth();

export default {
  fetch(request) {
    const url = new URL(request.url);
    const action = url.pathname === '/api/zhihu-oauth' ? url.searchParams.get('action') : undefined;
    return handle(request, action);
  },
};
