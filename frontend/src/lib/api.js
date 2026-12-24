const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');
const KEY = 'doorbook-token';

export const token = {
  get: () => localStorage.getItem(KEY) || sessionStorage.getItem(KEY),
  set(value, remember = true) {
    token.clear();
    (remember ? localStorage : sessionStorage).setItem(KEY, value);
  },
  remembered: () => Boolean(localStorage.getItem(KEY)),
  clear() {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
  },
};

export async function api(path, { method = 'GET', body, signal } = {}) {
  const used = token.get();
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      signal,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(used && { Authorization: `Bearer ${used}` }) },
      body: body && JSON.stringify(body),
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error('Could not reach the server. Check your connection and try again.');
  }
  const data = await res.json().catch((err) => {
    // A reply that was cut off is not an empty reply: never hand it to the page as data.
    if (err.name === 'AbortError') throw err;
    if (res.ok) throw new Error('The reply from the server was cut off. Please try again.');
    return {};
  });
  if (!res.ok) {
    if (res.status === 401 && used && token.get() === used) window.dispatchEvent(new Event('doorbook:signed-out'));
    throw Object.assign(new Error(data.message || 'Something went wrong. Please try again.'), { status: res.status, data });
  }
  return data;
}
export const post = (path, body = {}) => api(path, { method: 'POST', body });
export const patch = (path, body) => api(path, { method: 'PATCH', body });
export const remove = (path) => api(path, { method: 'DELETE' });

export const query = (params) => {
  const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== '' && v !== undefined && v !== null));
  return q.toString() ? `?${q}` : '';
};

export const photoUrl = (key) => `${BASE}/photos/${key}`;

// Phone photos are far larger than a screen needs, so they are made smaller here first.
async function shrink(file) {
  const picture = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error(`${file.name} could not be opened. Use a JPG, PNG or WebP photo.`);
  });
  const scale = Math.min(1, 1600 / Math.max(picture.width, picture.height));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(picture.width * scale), height: Math.round(picture.height * scale) });
  const draw = canvas.getContext('2d');
  draw.fillStyle = '#fff';
  draw.fillRect(0, 0, canvas.width, canvas.height);
  draw.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.82));
}
export async function uploadPhoto(repair, file) {
  const body = await shrink(file);
  let res;
  try {
    res = await fetch(`${BASE}/repairs/${repair}/photos`, { method: 'POST', headers: { 'Content-Type': 'image/jpeg', Authorization: `Bearer ${token.get()}` }, body });
  } catch {
    throw new Error('The photo did not upload. Check your connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'The photo did not upload.');
  return data;
}
