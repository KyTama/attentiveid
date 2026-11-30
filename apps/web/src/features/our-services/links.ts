/**
 * Where each care area on the home page goes in the services site (ourservices.attentiveid.com), shown inside /our-services.
 * The part after # is understood by the services site: #detail-<service id> opens one service, #layanan-<category> a category,
 * #cari-<word> a search. If the services team renames a service id, change it here.
 */
export const CARE_AREA_SERVICE_HASH: Record<string, string> = {
  adult: '#detail-p-konseling-dewasa',
  assessment: '#layanan-asesmen',
  relationships: '#detail-p-konseling-couple',
  child: '#detail-p-konseling-anak',
  family: '#detail-p-konseling-family',
  // two services fit (career interest test, study and career direction): a search lists both
  career: '#cari-karier',
}

/** The /our-services address for a care area (the services overview when the area is not known). */
export const careAreaServiceLink = (topicKey: string): string => `/our-services${CARE_AREA_SERVICE_HASH[topicKey] ?? ''}`

/** A service's own address on this site, /our-services/<slug>, opens #detail-<slug> in the frame. */
export const SERVICE_SLUG = /^[A-Za-z0-9_-]{1,100}$/
export const serviceSlugHash = (slug: string | undefined): string => (slug && SERVICE_SLUG.test(slug) ? `#detail-${slug}` : '')

/** Only a plain fragment (letters, digits, - _ . %) is passed on to the frame. */
export const safeServicesHash = (hash: string): string => (/^#[\w%.-]{1,120}$/.test(hash) ? hash : '')

/** Page names the catalog keeps for itself. */
const RESERVED = ['our-services', 'app', 'api', 'files', 'img', 'fonts', 'login', 'admin', 'favicon', 'robots']

/**
 * What the frame loads. A service's slug is its own page in the catalog (/couple-counseling), so renaming it there is
 * followed here. Older addresses that carry a service id (p-...) or a fragment still open through the fragment.
 */
export const serviceFrameAddress = (base: string, slug: string | undefined, locationHash: string): string => {
  const hash = safeServicesHash(locationHash)
  if (!hash && slug && /^[a-z0-9][a-z0-9-]{0,99}$/.test(slug) && !slug.startsWith('p-') && !RESERVED.includes(slug)) {
    const url = new URL(base)
    url.pathname = `/${slug}`
    return url.href
  }
  return `${base}${hash || serviceSlugHash(slug)}`
}

