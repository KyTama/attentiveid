/** A psychologist as the MHCU report generator offers them: the name as printed, and the SIPP number if the profile has one. */
export interface ReportPsychologist {
  id: string
  name: string
  sipp: string
}

/**
 * The SIPP number in a licence line: after "SIPP" or "SIPPK" ("SIPP 20250389-2025-0371"), or the whole line when it is only the
 * number ("20190974-2021-02-1552"). "SIPP Proses ..." (in process), STR numbers and descriptions have none.
 */
export const sippOf = (license: string | undefined): string => {
  const line = (license ?? '').trim()
  return line.match(/\bSIPPK?\s+(\d[0-9A-Za-z/.-]*)/i)?.[1] ?? (/^\d{6,}(?:-\d+)+$/.test(line) ? line : '')
}

interface Listed {
  id: string
  name: string
  credential?: string
  licenseNumber?: string
}

/** Name with the titles after it, as signed on a report, for each psychologist listed on the site. */
export const reportPsychologists = (listed: Listed[]): ReportPsychologist[] =>
  listed
    .map((item) => {
      const credential = (item.credential ?? '').trim()
      const name = credential && !item.name.includes(credential) ? `${item.name.trim()}, ${credential}` : item.name.trim()
      return { id: item.id, name, sipp: sippOf(item.licenseNumber) }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
