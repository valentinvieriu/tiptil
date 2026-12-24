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
      return `https://${domain}`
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
