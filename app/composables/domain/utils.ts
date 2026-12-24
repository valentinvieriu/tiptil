import { namecheapTLDs } from '~/utils/tlds'
import { DomainAvailabilityStatus } from './types'
import { resolveTld } from './tld'

const NAMECHEAP_SEARCH_URL = 'https://www.namecheap.com/domains/registration/results/?domain='

// Domainr shows the status of a name, its WHOIS record and a choice of
// registrars, and it knows endings that Namecheap does not sell.
const DOMAINR_URL = 'https://domainr.com/'

/**
 * Generates a registration, information, or visit link for a domain
 * based on its availability status. No link carries an affiliate code.
 */
export const generateLink = (domain: string, status: DomainAvailabilityStatus): string => {
  switch (status) {
    case DomainAvailabilityStatus.REGISTERED:
      // http on purpose: browsers try https first and fall back. In a sample of
      // 167 reachable sites (2026-12-24), 10 answered only on http.
      return `http://${domain}`
    case DomainAvailabilityStatus.AVAILABLE:
      return namecheapTLDs.includes(`.${resolveTld(domain)}`)
        ? `${NAMECHEAP_SEARCH_URL}${domain}`
        : `${DOMAINR_URL}${domain}`
    // Reserved, unsure and failed names: no shop can sell or settle them, so
    // the link goes to a neutral page.
    default:
      return `${DOMAINR_URL}${domain}`
  }
}
