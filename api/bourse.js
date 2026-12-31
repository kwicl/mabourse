/**
 * Fonction serverless Vercel : derniers cours de la Bourse de Casablanca, et de quelques actions étrangères (FOREIGN).
 * Lit le bandeau des cours de la page d'accueil du site officiel (casablanca-bourse.com), que le navigateur
 * ne peut pas lire directement depuis un autre site. Réponse gardée 30 s par Vercel : quel que soit le nombre
 * d'appareils, le site n'est lu qu'une fois toutes les 30 s au plus.
 * Aussi utilisée par le serveur de développement (voir vite.config.js).
 */
import https from 'node:https';
import { rootCertificates } from 'node:tls';

// Le site n'envoie pas son certificat intermédiaire : sans lui, Node refuse la connexion. Il est donc fourni ici
// (Sectigo Public Server Authentication CA DV R36, public) ; la vérification complète du certificat reste active.
const INTERMEDIATE = `-----BEGIN CERTIFICATE-----
MIIGTDCCBDSgAwIBAgIQOXpmzCdWNi4NqofKbqvjsTANBgkqhkiG9w0BAQwFADBf
MQswCQYDVQQGEwJHQjEYMBYGA1UEChMPU2VjdGlnbyBMaW1pdGVkMTYwNAYDVQQD
Ey1TZWN0aWdvIFB1YmxpYyBTZXJ2ZXIgQXV0aGVudGljYXRpb24gUm9vdCBSNDYw
HhcNMjEwMzIyMDAwMDAwWhcNMzYwMzIxMjM1OTU5WjBgMQswCQYDVQQGEwJHQjEY
MBYGA1UEChMPU2VjdGlnbyBMaW1pdGVkMTcwNQYDVQQDEy5TZWN0aWdvIFB1Ymxp
YyBTZXJ2ZXIgQXV0aGVudGljYXRpb24gQ0EgRFYgUjM2MIIBojANBgkqhkiG9w0B
AQEFAAOCAY8AMIIBigKCAYEAljZf2HIz7+SPUPQCQObZYcrxLTHYdf1ZtMRe7Yeq
RPSwygz16qJ9cAWtWNTcuICc++p8Dct7zNGxCpqmEtqifO7NvuB5dEVexXn9RFFH
12Hm+NtPRQgXIFjx6MSJcNWuVO3XGE57L1mHlcQYj+g4hny90aFh2SCZCDEVkAja
EMMfYPKuCjHuuF+bzHFb/9gV8P9+ekcHENF2nR1efGWSKwnfG5RawlkaQDpRtZTm
M64TIsv/r7cyFO4nSjs1jLdXYdz5q3a4L0NoabZfbdxVb+CUEHfB0bpulZQtH1Rv
38e/lIdP7OTTIlZh6OYL6NhxP8So0/sht/4J9mqIGxRFc0/pC8suja+wcIUna0HB
pXKfXTKpzgis+zmXDL06ASJf5E4A2/m+Hp6b84sfPAwQ766rI65mh50S0Di9E3Pn
2WcaJc+PILsBmYpgtmgWTR9eV9otfKRUBfzHUHcVgarub/XluEpRlTtZudU5xbFN
xx/DgMrXLUAPaI60fZ6wA+PTAgMBAAGjggGBMIIBfTAfBgNVHSMEGDAWgBRWc1hk
lfmSGrASKgRieaFAFYghSTAdBgNVHQ4EFgQUaMASFhgOr872h6YyV6NGUV3LBycw
DgYDVR0PAQH/BAQDAgGGMBIGA1UdEwEB/wQIMAYBAf8CAQAwHQYDVR0lBBYwFAYI
KwYBBQUHAwEGCCsGAQUFBwMCMBsGA1UdIAQUMBIwBgYEVR0gADAIBgZngQwBAgEw
VAYDVR0fBE0wSzBJoEegRYZDaHR0cDovL2NybC5zZWN0aWdvLmNvbS9TZWN0aWdv
UHVibGljU2VydmVyQXV0aGVudGljYXRpb25Sb290UjQ2LmNybDCBhAYIKwYBBQUH
AQEEeDB2ME8GCCsGAQUFBzAChkNodHRwOi8vY3J0LnNlY3RpZ28uY29tL1NlY3Rp
Z29QdWJsaWNTZXJ2ZXJBdXRoZW50aWNhdGlvblJvb3RSNDYucDdjMCMGCCsGAQUF
BzABhhdodHRwOi8vb2NzcC5zZWN0aWdvLmNvbTANBgkqhkiG9w0BAQwFAAOCAgEA
YtOC9Fy+TqECFw40IospI92kLGgoSZGPOSQXMBqmsGWZUQ7rux7cj1du6d9rD6C8
ze1B2eQjkrGkIL/OF1s7vSmgYVafsRoZd/IHUrkoQvX8FZwUsmPu7amgBfaY3g+d
q1x0jNGKb6I6Bzdl6LgMD9qxp+3i7GQOnd9J8LFSietY6Z4jUBzVoOoz8iAU84OF
h2HhAuiPw1ai0VnY38RTI+8kepGWVfGxfBWzwH9uIjeooIeaosVFvE8cmYUB4TSH
5dUyD0jHct2+8ceKEtIoFU/FfHq/mDaVnvcDCZXtIgitdMFQdMZaVehmObyhRdDD
4NQCs0gaI9AAgFj4L9QtkARzhQLNyRf87Kln+YU0lgCGr9HLg3rGO8q+Y4ppLsOd
unQZ6ZxPNGIfOApbPVf5hCe58EZwiWdHIMn9lPP6+F404y8NNugbQixBber+x536
WrZhFZLjEkhp7fFXf9r32rNPfb74X/U90Bdy4lzp3+X1ukh1BuMxA/EEhDoTOS3l
7ABvc7BYSQubQ2490OcdkIzUh3ZwDrakMVrbaTxUM2p24N6dB+ns2zptWCva6jzW
r8IWKIMxzxLPv5Kt3ePKcUdvkBU/smqujSczTzzSjIoR5QqQA6lN1ZRSnuHIWCvh
JEltkYnTAH41QJ6SAWO66GrrUESwN/cgZzL4JLEqz1Y=
-----END CERTIFICATE-----`;
const SOURCE = 'https://www.casablanca-bourse.com/';
// Actions étrangères suivies : page Boursorama de la valeur, cours converti en MAD au taux du jour
const FOREIGN = [{ name: 'DANONE', market: 'Paris', currency: 'EUR', url: 'https://www.boursorama.com/cours/1rPBN/' }];
const number = (s) => Number(String(s).replace(/[\s\u00a0\u202f]|&nbsp;/g, '').replace(',', '.'));
const ENTITIES = { '&amp;': '&', '&#039;': "'", '&quot;': '"', '&nbsp;': ' ' };

/** [{ name, price, change }] ; `change` : variation du jour en %. */
export function parseQuotes(html) {
  const item = /<span class="ticker">([^<]+)<\/span>[\s\S]*?class="stockprice">([^<]+)<[\s\S]*?class="stockpricevar (\w+)">([^<]*)</g;
  const quotes = new Map();
  for (const [, name, price, way, change] of html.matchAll(item)) {
    const p = number(price);
    if (!(p > 0)) continue;
    const label = name.replace(/&(?:amp|#039|quot|nbsp);/g, (e) => ENTITIES[e]).trim();
    quotes.set(label, { name: label, price: p, change: (way === 'decrease' ? -1 : 1) * (Math.abs(number(change)) || 0) });
  }
  return [...quotes.values()];
}

function read(url) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { ca: [...rootCertificates, INTERMEDIATE], headers: { 'User-Agent': 'Mozilla/5.0 (compatible; finance-app)' }, signal: AbortSignal.timeout(9000) }, (r) => {
      if (r.statusCode !== 200) {
        r.resume();
        reject(new Error(`HTTP ${r.statusCode}`));
        return;
      }
      let body = '';
      r.setEncoding('utf8');
      r.on('data', (part) => (body += part));
      r.on('end', () => resolve(body));
      r.on('error', reject);
    });
    req.on('error', reject);
  });
}

/** Cours de la valeur affichée par une page Boursorama : { price, change, currency }. */
export function parseForeign(html) {
  const at = html.indexOf('class="c-faceplate__price');
  const block = at < 0 ? '' : html.slice(at, at + 1500);
  const price = number(/data-ist-last>([^<]+)</.exec(block)?.[1] ?? '');
  const currency = /price-currency">\s*([A-Z]{3})/.exec(block)?.[1];
  const change = number((/data-ist-variation>([^<]+)</.exec(block)?.[1] ?? '').replace('%', '').replace('−', '-'));
  if (!(price > 0) || !currency) throw new Error('Cours illisible');
  return { price, currency, change: Number.isFinite(change) ? change : 0 };
}

// Taux de change : publié une fois par jour, relu toutes les heures au plus
const rates = new Map();
async function madRate(currency) {
  const known = rates.get(currency);
  if (known && Date.now() - known.at < 3600000) return known.rate;
  const rate = JSON.parse(await read(`https://open.er-api.com/v6/latest/${currency}`))?.rates?.MAD;
  if (!(rate > 0)) throw new Error('Taux de change illisible');
  rates.set(currency, { rate, at: Date.now() });
  return rate;
}

async function fetchForeign({ name, market, currency, url }) {
  const [page, rate] = await Promise.all([read(url), madRate(currency)]);
  const quote = parseForeign(page);
  if (quote.currency !== currency) throw new Error('Devise inattendue');
  return { name, market, currency, local: quote.price, change: quote.change, price: Math.round(quote.price * rate * 100) / 100 };
}

export async function fetchQuotes() {
  // Une action étrangère illisible ne bloque pas les autres : l'app garde alors son dernier cours connu
  const foreign = Promise.allSettled(FOREIGN.map(fetchForeign));
  const quotes = parseQuotes(await read(SOURCE));
  // Page changée ou incomplète : mieux vaut une erreur que des cours faux
  if (quotes.length < 20) throw new Error('Cours illisibles');
  const others = (await foreign).filter((r) => r.status === 'fulfilled').map((r) => r.value);
  return { ok: true, at: new Date().toISOString(), quotes: [...quotes, ...others] };
}

export default async function handler(req, res) {
  try {
    const data = await fetchQuotes();
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
    return res.status(200).json(data);
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ ok: false, error: `Bourse de Casablanca injoignable : ${e.message}` });
  }
}
