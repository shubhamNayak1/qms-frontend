import apiClient from '../api/axios';

// A text holds the address of its pictures (/api/v1/dms/inline-images/…). The browser can't
// load that by itself: it needs the sign-in. So the picture is fetched here and shown through
// srcset. The address in src, which is what gets saved, stays as it is; the server drops srcset.
const STORED = /^\/api\/v1\/dms\/inline-images\//;
const NOTHING = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
const loaded = new Map();   // address → promise of a local address

const load = (src) => {
  if (!loaded.has(src)) {
    loaded.set(src, apiClient.get(src, { responseType: 'blob' }).then(({ data }) => URL.createObjectURL(data)));
    loaded.get(src).catch(() => loaded.delete(src));   // the next look tries again
  }
  return loaded.get(src);
};

export const showPicture = (img) => {
  const src = img.getAttribute('src') || '';
  if (!STORED.test(src)) return;
  img.setAttribute('srcset', NOTHING);
  load(src).then((url) => img.setAttribute('srcset', url))
    .catch(() => { img.removeAttribute('srcset'); img.setAttribute('alt', 'This picture could not be loaded'); });
};
