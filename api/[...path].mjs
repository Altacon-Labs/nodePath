import {handler as apiHandler} from '../apps/api/src/app.mjs';

export default function handler(req, res) {
  const originalUrl = req.url;
  req.url = (originalUrl || '/').replace(/^\/api(?=\/|[?#]|$)/, '') || '/';
  try {
    return apiHandler(req, res);
  } finally {
    req.url = originalUrl;
  }
}