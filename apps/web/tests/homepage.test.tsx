import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createDefaultLandingContent, type LandingContentMutation } from '@attentiveid/shared'
import i18n from '../src/i18n'
import { Homepage } from '../src/components/landing/Homepage'
import { SiteFooter } from '../src/components/landing/SiteFooter'
import { LandingContentContext, sanitizeCmsHref } from '../src/features/content/landing-content-context'
import { LandingContentProvider } from '../src/features/content/LandingContentProvider'
import { resetPublishedLocationsCacheForTests } from '../src/features/content/use-published-locations'
import { psychologists } from '../src/data/psychologists'

function renderHomepage() {
  return render(
    <MemoryRouter>
      <Homepage />
    </MemoryRouter>,
  )
}

describe('homepage', () => {
  beforeEach(async () => {
    resetPublishedLocationsCacheForTests()
    await i18n.changeLanguage('en')
  })

  it('presents the new care narrative and directory routes', async () => {
    const user = userEvent.setup()
    renderHomepage()

    expect(
      screen.getByRole('heading', {
        name: /licensed clinical psychology bureau|support starts with feeling understood/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: /explore services|find your psychologist/i })[0],
    ).toHaveAttribute('href', '/psychologists')
    expect(await screen.findByRole('heading', { name: /find someone you can actually talk to/i })).toBeInTheDocument()
    expect(await screen.findByRole('link', { name: /view syazka's profile/i })).toHaveAttribute(
      'href',
      '/psychologists/syazka',
    )
    expect(await screen.findAllByRole('button', { name: /adult clinical|child and adolescent|educational|psychology scientist|ilmuwan psikologi/i })).toHaveLength(psychologists.length)
    expect(screen.getByText('20190974-2021-02-1552')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /gita adult clinical/i }))
    expect(screen.getByText('20200657-2023-02-2669')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /view gita's profile/i })).toHaveAttribute('href', '/psychologists/gita')
    expect(screen.getByRole('link', { name: /read our google reviews/i })).toHaveAttribute(
      'href',
      expect.stringContaining('google.com/maps'),
    )
  })

  it('opens and closes FAQ answers with accessible state', async () => {
    const user = userEvent.setup()
    renderHomepage()

    const question = screen.getByRole('button', {
      name: /can i talk to someone even if i am not sure what i need help with/i,
    })

    expect(question).toHaveAttribute('aria-expanded', 'false')
    await user.click(question)
    expect(question).toHaveAttribute('aria-expanded', 'true')
    await waitFor(() => {
      expect(screen.getByText(/you do not need a diagnosis or a perfectly defined problem/i)).toBeVisible()
    })
    await user.click(question)
    expect(question).toHaveAttribute('aria-expanded', 'false')
  })

  it('switches the complete homepage to Indonesian', async () => {
    const user = userEvent.setup()
    renderHomepage()

    await user.click(screen.getAllByRole('button', { name: /switch language to bahasa indonesia/i })[0])

    expect(
      await screen.findByRole('heading', {
        name: /biro psikologi klinis & konseling profesional berizin resmi|dukungan dimulai saat kamu merasa dipahami/i,
      }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: /lihat layanan|temukan psikologmu/i })[0],
    ).toHaveAttribute('href', '/psychologists')
  })

  it('keeps external WhatsApp actions safe', async () => {
    renderHomepage()

    await waitFor(() => {
      expect(screen.getAllByRole('link').some((link) => link.getAttribute('href')?.startsWith('https://wa.me/'))).toBe(true)
    })

    const whatsappLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.startsWith('https://wa.me/'))

    expect(whatsappLinks.length).toBeGreaterThan(0)
    for (const link of whatsappLinks) {
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
      expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'))
    }
  })

  it('shows all six care areas, each linking to its service on the services page, without a "plan your consultation" link', async () => {
    renderHomepage()

    const links = screen.getAllByRole('link', { name: /learn more:/i })
    expect(links).toHaveLength(6)
    const expectedHrefs = [
      '/our-services#detail-p-konseling-dewasa',
      '/our-services#layanan-asesmen',
      '/our-services#detail-p-konseling-couple',
      '/our-services#detail-p-konseling-anak',
      '/our-services#detail-p-konseling-family',
      '/our-services#cari-karier',
    ]
    links.forEach((link, index) => {
      expect(link).toHaveAttribute('href', expectedHrefs[index])
    })
    // the cards no longer carry their own "Plan your consultation" link: the services page shows how to book
    const section = document.getElementById('support') as HTMLElement
    expect(within(section).queryByRole('link', { name: /plan your consultation/i })).toBeNull()
    expect(screen.getByRole('heading', { name: /child and adolescent support/i })).toBeInTheDocument()
    await screen.findByRole('link', { name: /view syazka's profile/i })
  })

  it('renders hero trust metrics with accessible values', () => {
    renderHomepage()

    expect(screen.getByLabelText('3,000+')).toBeInTheDocument()
    expect(screen.getByLabelText('18')).toBeInTheDocument()
    expect(screen.getByLabelText('5.0')).toBeInTheDocument()
    expect(screen.getByLabelText('53')).toBeInTheDocument()
    expect(screen.getByText('Sessions delivered')).toBeInTheDocument()
    expect(screen.getByText('Psychologists')).toBeInTheDocument()
    expect(screen.getByText('Google rating')).toBeInTheDocument()
    expect(screen.getByText('Google reviews')).toBeInTheDocument()
  })

  it('closes mobile navigation with Escape and restores toggle focus', async () => {
    const user = userEvent.setup()
    renderHomepage()

    const toggle = screen.getByRole('button', { name: /open navigation menu/i })
    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    await user.tab()
    await user.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(toggle).toHaveFocus()
  })

  it('renders hero campaign redirect links safely with external target and rel', () => {
    renderHomepage()

    const freeSessionLinks = screen.getAllByRole('link', { name: /first free session/i })
    expect(freeSessionLinks.length).toBeGreaterThanOrEqual(1)
    for (const link of freeSessionLinks) {
      expect(link).toHaveAttribute('href', 'https://free-session.attentiveid.com')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
      expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'))
    }

    const bookingLinks = screen.getAllByRole('link', { name: /booking \/ reserve psychologist/i })
    expect(bookingLinks.length).toBeGreaterThanOrEqual(1)
    for (const link of bookingLinks) {
      expect(link).toHaveAttribute('href', 'https://booking.attentiveid.com/')
      expect(link).toHaveAttribute('target', '_blank')
      expect(link).toHaveAttribute('rel', expect.stringContaining('noopener'))
      expect(link).toHaveAttribute('rel', expect.stringContaining('noreferrer'))
    }

    const assessmentLinks = screen
      .getAllByRole('link')
      .filter((link) => link.getAttribute('href')?.includes('assessment.attentiveid.com'))
    expect(assessmentLinks).toHaveLength(0)
  })

  it('supports editable, adjustable, hideable, and deletable featured campaigns & portals', () => {
    const localized = (id: string, en: string) => ({ id, en })
    const customHeroSection: LandingContentMutation['sections'][0] = {
      key: 'hero',
      visible: true,
      headline: localized('Headline ID', 'Headline EN'),
      description: localized('Desc ID', 'Desc EN'),
      primaryCta: localized('Mulai', 'Start'),
      secondaryCta: localized('Eksplor', 'Explore'),
      items: [
        { id: 'm1', position: 0, title: localized('Sesi', 'Sessions'), description: localized('3,000+', '3,000+') },
        { id: 'm2', position: 1, title: localized('Psikolog', 'Psychologists'), description: localized('18', '18') },
        { id: 'm3', position: 2, title: localized('Rating', 'Rating'), description: localized('5.0', '5.0') },
      ],
      campaigns: {
        visible: true,
        showFloatingDock: false,
        eyebrow: localized('Portal Kustom', 'Custom Initiatives & Portals'),
        description: localized('Subjudul Kustom', 'Custom portal subtitle'),
        cards: [
          {
            id: 'custom-1',
            visible: true,
            theme: 'emerald',
            icon: 'shield',
            badge: localized('EKSKLUSIF', 'EXCLUSIVE'),
            title: localized('Layanan Korporat', 'Enterprise Care Portal'),
            description: localized('Solusi B2B', 'Dedicated B2B wellness portal'),
            cta: localized('Buka Portal', 'Launch Portal'),
            url: 'https://booking.attentiveid.com/enterprise',
          },
          {
            id: 'hidden-2',
            visible: false,
            theme: 'gold',
            icon: 'gift',
            badge: localized('HIDDEN', 'HIDDEN'),
            title: localized('Kartu Tersembunyi', 'Hidden Campaign Card'),
            description: localized('Disembunyikan', 'Should not render'),
            cta: localized('Klaim', 'Claim'),
            url: 'https://free-session.attentiveid.com',
          },
        ],
      },
    }

    const { unmount } = render(
      <MemoryRouter>
        <LandingContentContext.Provider
          value={{
            locale: 'en',
            content: { sections: [customHeroSection] as unknown as LandingContentMutation['sections'] },
          }}
        >
          <Homepage />
        </LandingContentContext.Provider>
      </MemoryRouter>,
    )

    expect(screen.getByText('Custom Initiatives & Portals')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Enterprise Care Portal' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Hidden Campaign Card' })).not.toBeInTheDocument()
    expect(screen.queryByRole('complementary', { name: /featured campaigns/i })).not.toBeInTheDocument()

    unmount()

    // Now test hiding the entire Featured Campaigns & Portals section
    render(
      <MemoryRouter>
        <LandingContentContext.Provider
          value={{
            locale: 'en',
            content: {
              sections: [
                {
                  ...customHeroSection,
                  campaigns: {
                    ...customHeroSection.campaigns!,
                    visible: false,
                  },
                },
              ] as unknown as LandingContentMutation['sections'],
            },
          }}
        >
          <Homepage />
        </LandingContentContext.Provider>
      </MemoryRouter>,
    )

    expect(screen.queryByText('Custom Initiatives & Portals')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Enterprise Care Portal' })).not.toBeInTheDocument()
  })

  it('renders all 5 attentive_hero_v3 slides, supports tab switching, and enforces safe coming-soon CTA & visibility toggling', async () => {
    const user = userEvent.setup()
    const { unmount } = renderHomepage()

    // All 5 v3 carousel tabs are rendered
    const practiceTab = screen.getByRole('tab', { name: /our practice/i })
    const petTab = screen.getByRole('tab', { name: /pet garden/i })
    const big10Tab = screen.getByRole('tab', { name: /free big 10 \+ session/i })
    const briefTab = screen.getByRole('tab', { name: /scientific brief/i })
    const ellaTab = screen.getByRole('tab', { name: /meet ella/i })

    expect(practiceTab).toHaveAttribute('aria-selected', 'true')
    expect(petTab).toBeInTheDocument()
    expect(big10Tab).toBeInTheDocument()
    expect(briefTab).toBeInTheDocument()
    expect(ellaTab).toBeInTheDocument()

    // Switch to Slide 02 (Pet garden)
    await user.click(petTab)
    expect(screen.getByRole('heading', { name: /come in\. make yourself at home/i })).toBeInTheDocument()

    // Switch to Slide 03 (Free Big 10 + session): Big 10 links to big10.attentiveid.com safely
    await user.click(big10Tab)
    expect(screen.getByRole('heading', { name: /see your personality/i })).toBeInTheDocument()
    const big10Link = screen.getByRole('link', { name: /take the big 10/i })
    expect(big10Link).toHaveAttribute('href', 'https://big10.attentiveid.com/')
    expect(big10Link).toHaveAttribute('target', '_blank')
    expect(big10Link).toHaveAttribute('rel', expect.stringContaining('noopener'))
    expect(screen.getByRole('link', { name: /claim your first session/i })).toHaveAttribute(
      'href',
      'https://free-session.attentiveid.com',
    )

    // Switch to Slide 04 (Scientific brief): both buttons route to /sci-brief
    await user.click(briefTab)
    expect(screen.getByRole('heading', { name: /research, made readable/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /read the latest brief/i })).toHaveAttribute('href', '/sci-brief')
    expect(screen.getByRole('link', { name: /all briefs/i })).toHaveAttribute('href', '/sci-brief')

    // Switch to Slide 05 (Meet Ella): links to Ella's detail profile
    await user.click(ellaTab)
    expect(screen.getByRole('heading', { name: /steady hands for hard stories/i })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /get to know ella/i })).toHaveAttribute('href', '/psychologists/gisella')

    unmount()

    // Verify per-slide visibility filtering from CMS hides disabled slides
    const localized = (id: string, en: string) => ({ id, en })
    const heroWithHiddenSlide = {
      key: 'hero',
      visible: true,
      headline: localized('Ruang tenang.', 'Come in. **Make yourself comfortable.**'),
      description: localized('Deskripsi.', 'Description.'),
      primaryCta: localized('Mulai', 'Find your psychologist'),
      primaryCtaUrl: '/psychologists',
      secondaryCta: localized('Lokasi', 'Visit our Kemang studio'),
      secondaryCtaUrl: '#locations',
      slideItems: [
        {
          id: 'practice',
          visible: true,
          layout: 'practice',
          tabLabel: localized('Ruang kami', 'Our practice'),
          tag: localized('Layanan', 'Welcome in'),
          headline: localized('Masuklah.', 'Come in.'),
          description: localized('Deskripsi 1.', 'Desc 1.'),
          primaryCta: localized('Cari psikolog', 'Find your psychologist'),
          primaryCtaUrl: '',
        },
        {
          id: 'big10-offer',
          visible: false,
          layout: 'big10',
          tabLabel: localized('Big 10 tersembunyi', 'Hidden Big 10 Slide'),
          tag: localized('Tersembunyi', 'Hidden'),
          headline: localized('Tersembunyi', 'Hidden Slide Heading'),
          description: localized('Tidak tampil', 'Not rendered'),
          primaryCta: localized('Mulai', 'Take the Big 10'),
          primaryCtaUrl: '',
        },
      ],
      items: [
        { id: 'metric-1', position: 0, title: localized('Sesi', 'Sessions'), description: localized('3,000+', '3,000+') },
        { id: 'metric-2', position: 1, title: localized('Psikolog', 'Psychologists'), description: localized('18', '18') },
        { id: 'metric-3', position: 2, title: localized('Rating', 'Rating'), description: localized('5.0', '5.0') },
      ],
    }

    render(
      <MemoryRouter>
        <LandingContentContext.Provider
          value={{
            locale: 'en',
            content: { sections: [heroWithHiddenSlide] as unknown as LandingContentMutation['sections'] },
          }}
        >
          <Homepage />
        </LandingContentContext.Provider>
      </MemoryRouter>,
    )

    expect(screen.getByRole('tab', { name: /our practice/i })).toBeInTheDocument()
    expect(screen.queryByRole('tab', { name: /hidden big 10 slide/i })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /find your psychologist.*soon/i })).toBeDisabled()
  })

  it('splits header Products menu into an Our Services link and Our Science dropdown', async () => {
    const user = userEvent.setup()
    renderHomepage()

    expect(screen.queryByRole('button', { name: /^products$|^produk$/i })).not.toBeInTheDocument()

    const ourServices = screen.getByRole('link', { name: /our services/i })
    expect(ourServices).toHaveAttribute('href', '/our-services')

    const ourScience = screen.getByRole('button', { name: /our science/i })
    await user.click(ourScience)
    const menuId = ourScience.getAttribute('aria-controls')!
    const menu = document.getElementById(menuId)!
    expect(menu).toBeInTheDocument()
    expect(menu.querySelector('a[href="/articles"]')).toHaveTextContent('Academic Articles')
    expect(menu.querySelector('a[href="/sci-brief"]')).toHaveTextContent('Scientific Brief')
    expect(menu.querySelector('a[href="/laboratory"]')).toHaveTextContent('Laboratory')

    await user.click(screen.getByRole('button', { name: /open navigation menu/i }))
    const mobileDrawer = document.getElementById('homepage-mobile-menu')!
    expect(mobileDrawer.querySelector('a[href="/our-services"]')).toHaveTextContent('Our Services')
    const mobileScienceToggle = Array.from(mobileDrawer.querySelectorAll('button')).find((btn) =>
      btn.textContent?.includes('Our Science'),
    )!
    await user.click(mobileScienceToggle)
    expect(mobileDrawer.querySelector('a[href="/articles"]')).toHaveTextContent('Academic Articles')
    expect(mobileDrawer.querySelector('a[href="/sci-brief"]')).toHaveTextContent('Scientific Brief')
    expect(mobileDrawer.querySelector('a[href="/laboratory"]')).toHaveTextContent('Laboratory')

    await act(async () => {
      await i18n.changeLanguage('id')
    })

    const layananLinks = await screen.findAllByRole('link', { name: /layanan kami/i })
    expect(layananLinks[0]).toHaveAttribute('href', '/our-services')
    const desktopScienceId = screen.getAllByRole('button', { name: /riset kami/i })[0]
    await user.click(desktopScienceId)
    const desktopMenuId = desktopScienceId.getAttribute('aria-controls')!
    const desktopMenuIdEl = document.getElementById(desktopMenuId)!
    expect(desktopMenuIdEl.querySelector('a[href="/articles"]')).toHaveTextContent('Artikel Ilmiah')
    expect(desktopMenuIdEl.querySelector('a[href="/sci-brief"]')).toHaveTextContent('Ringkasan Ilmiah')
    expect(desktopMenuIdEl.querySelector('a[href="/laboratory"]')).toHaveTextContent('Laboratorium')

    expect(mobileDrawer.querySelector('a[href="/our-services"]')).toHaveTextContent('Layanan kami')
    expect(mobileDrawer.querySelector('a[href="/articles"]')).toHaveTextContent('Artikel Ilmiah')
    expect(mobileDrawer.querySelector('a[href="/sci-brief"]')).toHaveTextContent('Ringkasan Ilmiah')
    expect(mobileDrawer.querySelector('a[href="/laboratory"]')).toHaveTextContent('Laboratorium')
  })

  it('animates hero tab progress smoothly and continues autoplay after clicking a tab', async () => {
    vi.useFakeTimers()
    try {
      renderHomepage()

      const petTab = screen.getByRole('tab', { name: /pet garden/i })
      const big10Tab = screen.getByRole('tab', { name: /free big 10 \+ session/i })

      fireEvent.click(petTab)
      expect(petTab).toHaveAttribute('aria-selected', 'true')

      const progressEl = screen.getByTestId('hero-tab-progress-hero-slide-2')
      await act(async () => {
        await vi.advanceTimersByTimeAsync(3500)
      })

      const transform = progressEl.style.transform
      const match = transform.match(/scaleX\(([^)]+)\)/)
      expect(match).not.toBeNull()
      const midScale = Number.parseFloat(match![1])
      expect(midScale).toBeGreaterThan(0.3)
      expect(midScale).toBeLessThan(0.8)

      await act(async () => {
        await vi.advanceTimersByTimeAsync(3700)
      })

      expect(big10Tab).toHaveAttribute('aria-selected', 'true')
    } finally {
      vi.useRealTimers()
    }
  })

  it('renders custom Slide 3 steps and custom uploaded media when configured in CMS', async () => {
    const user = userEvent.setup()
    const localized = (id: string, en: string) => ({ id, en })
    const customHeroSection = {
      key: 'hero',
      visible: true,
      headline: localized('Headline ID', 'Headline EN'),
      description: localized('Desc ID', 'Desc EN'),
      primaryCta: localized('Mulai', 'Start'),
      secondaryCta: localized('Eksplor', 'Explore'),
      slideItems: [
        {
          id: 'hero-slide-1',
          visible: true,
          layout: 'practice',
          tabLabel: localized('Praktik kami', 'Our practice'),
          tag: localized('Layanan', 'Practice'),
          headline: localized('Headline 1', 'Headline 1'),
          description: localized('Desc 1', 'Desc 1'),
          primaryCta: localized('Mulai', 'Start'),
          primaryCtaUrl: '/psychologists',
          secondaryCta: localized('Lokasi', 'Locations'),
          secondaryCtaUrl: '#locations',
        },
        {
          id: 'hero-slide-2',
          visible: false,
          layout: 'pet-garden',
          tabLabel: localized('Taman', 'Pet garden'),
          tag: localized('Taman', 'Pet garden'),
          headline: localized('Taman', 'Pet garden'),
          description: localized('Desc 2', 'Desc 2'),
          primaryCta: localized('Mulai', 'Start'),
          primaryCtaUrl: '#locations',
          secondaryCta: localized('Lokasi', 'Locations'),
          secondaryCtaUrl: '#locations',
        },
        {
          id: 'hero-slide-3',
          visible: true,
          layout: 'big10',
          tabLabel: localized('Coba tes fokus 30 detik', 'Try a 30-second focus test'),
          tag: localized('PROFIL KOGNITIF LENGKAP', 'COMPLETE COGNITIVE PROFILE'),
          headline: localized('Kenali cara kamu **fokus, mengingat, dan merespons.**', 'See how you **focus, remember, and respond.**'),
          description: localized('Demo 30 detik.', 'Free 30-second demo task.'),
          steps: [
            localized('Uji fokus berkelanjutan', 'Test sustained attention'),
            localized('Uji memori kerja', 'Test working memory'),
            localized('Lihat skor kontrol respons', 'See response control score'),
          ],
          primaryCta: localized('Coba demo gratis', 'Try the free demo'),
          primaryCtaUrl: 'https://ourservices.attentiveid.com/?lang=en#demo-p-profil-kognitif-lengkap',
          secondaryCta: localized('Lihat detail asesmen', 'Explore the assessment'),
          secondaryCtaUrl: 'https://ourservices.attentiveid.com/profil-kognitif-lengkap',
          media: {
            reference: 'media/landing/hero-slide-3-mwvmzpwx-a3e7a4.png',
            width: 1448,
            height: 1086,
            alt: localized('Cuplikan demo Profil Kognitif', 'Cognitive Profile demo sample'),
          },
        },
      ],
      items: [
        { id: 'metric-1', position: 0, title: localized('Sesi', 'Sessions'), description: localized('3,000+', '3,000+') },
        { id: 'metric-2', position: 1, title: localized('Psikolog', 'Psychologists'), description: localized('18', '18') },
        { id: 'metric-3', position: 2, title: localized('Rating', 'Rating'), description: localized('5.0', '5.0') },
      ],
    }

    render(
      <MemoryRouter>
        <LandingContentContext.Provider
          value={{
            locale: 'en',
            content: { sections: [customHeroSection] as unknown as LandingContentMutation['sections'] },
          }}
        >
          <Homepage />
        </LandingContentContext.Provider>
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('tab', { name: /try a 30-second focus test/i }))

    expect(screen.getByText('Test sustained attention')).toBeInTheDocument()
    expect(screen.getByText('Test working memory')).toBeInTheDocument()
    expect(screen.getByText('See response control score')).toBeInTheDocument()
    expect(screen.queryByText('Take the Big 10')).not.toBeInTheDocument()

    const customImg = screen.getByRole('img', { name: 'Cognitive Profile demo sample' })
    expect(customImg).toHaveAttribute('src', '/media/landing/hero-slide-3-mwvmzpwx-a3e7a4.png')
    expect(customImg).toHaveAttribute('width', '1448')
    expect(customImg).toHaveAttribute('height', '1086')
    expect(screen.queryByText('Your scores vs. the norm')).not.toBeInTheDocument()
  })

  it('reorders sections via sectionOrder and hides #locations when ourLocations.visible is false', () => {
    const content = createDefaultLandingContent()
    content.sectionOrder = [
      'hero',
      'frequentlyAskedQuestions',
      'supportExplorer',
      'carePromise',
      'featuredPsychologists',
      'careJourney',
      'clientStories',
      'consultationReassurance',
      'ourLocations',
      'closingInvitation',
    ]

    const { rerender } = render(
      <MemoryRouter>
        <LandingContentProvider content={content}>
          <Homepage />
        </LandingContentProvider>
      </MemoryRouter>,
    )

    const faqEl = document.querySelector('[data-preview-section="frequentlyAskedQuestions"]')!
    const promiseEl = document.querySelector('[data-preview-section="carePromise"]')!
    expect(faqEl).toBeInTheDocument()
    expect(promiseEl).toBeInTheDocument()
    expect(faqEl.compareDocumentPosition(promiseEl) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(document.getElementById('locations')).toBeInTheDocument()

    const hiddenLocationsContent = structuredClone(content)
    hiddenLocationsContent.sections[9].visible = false

    rerender(
      <MemoryRouter>
        <LandingContentProvider content={hiddenLocationsContent}>
          <Homepage />
        </LandingContentProvider>
      </MemoryRouter>,
    )

    expect(document.getElementById('locations')).not.toBeInTheDocument()
    expect(document.querySelector('[data-preview-section="ourLocations"]')).not.toBeInTheDocument()
  })

  it('syncs OurLocations branch edits (name, status, highlights, mapsUrl) to both #locations and SiteFooter', () => {
    resetPublishedLocationsCacheForTests()
    const content = createDefaultLandingContent()
    const ourLocations = content.sections[9]
    ourLocations.branches[0] = {
      ...ourLocations.branches[0],
      name: { id: 'Attentive Kemang Flagship', en: 'Attentive Kemang Flagship' },
      status: 'active',
      mapsUrl: 'https://maps.app.goo.gl/updated-kemang',
      highlights: [{ id: 'Parkir Valet Gratis', en: 'Complimentary Valet Parking' }],
    }
    ourLocations.branches[1] = {
      ...ourLocations.branches[1],
      name: { id: 'Attentive Bandung Hub', en: 'Attentive Bandung Hub' },
      status: 'opening_soon',
      ctaLabel: undefined,
      mapsUrl: 'https://maps.app.goo.gl/bandung-soon',
      highlights: [{ id: 'Sesi Akhir Pekan', en: 'Weekend Slots Ready' }],
    }

    render(
      <MemoryRouter>
        <LandingContentProvider content={content}>
          <Homepage />
        </LandingContentProvider>
      </MemoryRouter>,
    )

    const locationsSection = document.getElementById('locations') as HTMLElement
    expect(within(locationsSection).getByRole('heading', { name: 'Attentive Kemang Flagship' })).toBeInTheDocument()
    expect(within(locationsSection).getByText('Complimentary Valet Parking')).toBeInTheDocument()
    expect(within(locationsSection).getByRole('heading', { name: 'Attentive Bandung Hub' })).toBeInTheDocument()
    expect(within(locationsSection).getByText('Weekend Slots Ready')).toBeInTheDocument()
    expect(within(locationsSection).getByRole('link', { name: /start with online session|konsultasi online sekarang/i })).toBeInTheDocument()
    expect(
      within(locationsSection)
        .getAllByRole('link')
        .some((link) => link.getAttribute('href') === 'https://maps.app.goo.gl/updated-kemang'),
    ).toBe(true)

    const footer = screen.getByRole('contentinfo')
    const kemangFooterLink = within(footer).getByRole('link', { name: /kemang flagship/i })
    expect(kemangFooterLink).toHaveAttribute('href', 'https://maps.app.goo.gl/updated-kemang')
    expect(kemangFooterLink).toHaveAttribute('target', '_blank')

    const bandungFooterLink = within(footer).getByRole('link', { name: /bandung hub/i })
    expect(bandungFooterLink).toHaveAttribute('href', '/#locations')
    expect(within(bandungFooterLink).getByText('Opening Soon')).toBeInTheDocument()
  })

  it('renders newly exposed optional CMS sub-fields across all sections', () => {
    const localized = (id: string, en: string) => ({ id, en })
    const content = createDefaultLandingContent()
    content.sections[0].eyebrow = localized('Eyebrow Hero ID', 'Custom Hero Eyebrow')
    content.sections[1].eyebrow = localized('Eyebrow Support ID', 'Custom Support Eyebrow')
    content.sections[1].actionLabel = localized('Lihat Detail', 'Explore Care Area')
    content.sections[2].eyebrow = localized('Eyebrow Promise ID', 'Custom Promise Eyebrow')
    content.sections[3].eyebrow = localized('Eyebrow Tim ID', 'Custom Team Eyebrow')
    content.sections[3].viewAllLabel = localized('Semua Psikolog Kami', 'Browse All Psychologists')
    content.sections[4].eyebrow = localized('Eyebrow Journey ID', 'Custom Journey Eyebrow')
    content.sections[4].stepLabel = localized('Fase', 'Phase')
    content.sections[4].items[0] = {
      ...content.sections[4].items[0],
      points: [localized('Poin Kustom ID', 'Custom Journey Point One')],
    }
    content.sections[5].eyebrow = localized('Eyebrow Cerita ID', 'Custom Stories Eyebrow')
    content.sections[5].reviewPrompt = localized('Prompt Ulasan ID', 'Custom Review Prompt Copy')
    content.sections[5].googleRatingLabel = localized('5.0 di Google ID', '4.98 Verified Rating')
    content.sections[5].googleActionLabel = localized('Baca Ulasan Google ID', 'See Verified Reviews')
    content.sections[6].eyebrow = localized('Eyebrow Biaya ID', 'Custom Pricing Eyebrow')
    content.sections[6].included = [localized('Ringkasan Sesi ID', 'Written Session Summary')]
    content.sections[6].onlineTitle = localized('Daring Privat ID', 'Encrypted Video Suite')
    content.sections[6].onlineDescription = localized('Deskripsi Daring ID', 'Join privately from home')
    content.sections[6].offlineTitle = localized('Tatap Muka ID', 'Soundproof Clinic Suite')
    content.sections[6].offlineDescription = localized('Deskripsi Tatap Muka ID', 'Visit our calm rooms')
    content.sections[6].imageCaption = localized('Keterangan Foto ID', 'Custom Room Caption')
    content.sections[7].eyebrow = localized('Eyebrow FAQ ID', 'Custom FAQ Eyebrow')
    content.sections[8].eyebrow = localized('Eyebrow Penutup ID', 'Custom Closing Eyebrow')
    content.sections[8].bookingCta = localized('Reservasi Cepat', 'Instant Intake Booking')

    render(
      <MemoryRouter>
        <LandingContentProvider content={content}>
          <Homepage />
        </LandingContentProvider>
      </MemoryRouter>,
    )

    expect(screen.getByText('Custom Hero Eyebrow')).toBeInTheDocument()
    expect(screen.getByText('Custom Support Eyebrow')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: /explore care area/i })).toHaveLength(6)
    expect(screen.getByText('Custom Promise Eyebrow')).toBeInTheDocument()
    expect(screen.getByText('Custom Team Eyebrow')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /browse all psychologists/i })).toBeInTheDocument()
    expect(screen.getByText('Custom Journey Eyebrow')).toBeInTheDocument()
    expect(screen.getAllByText('Phase')).toHaveLength(3)
    expect(screen.getByText('Custom Journey Point One')).toBeInTheDocument()
    expect(screen.getByText('Custom Stories Eyebrow')).toBeInTheDocument()
    expect(screen.getByText('Custom Review Prompt Copy')).toBeInTheDocument()
    expect(screen.getByText('4.98 Verified Rating')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /see verified reviews/i })).toBeInTheDocument()
    expect(screen.getByText('Custom Pricing Eyebrow')).toBeInTheDocument()
    expect(screen.getByText('Written Session Summary')).toBeInTheDocument()
    expect(screen.getByText('Encrypted Video Suite')).toBeInTheDocument()
    expect(screen.getByText('Join privately from home')).toBeInTheDocument()
    expect(screen.getByText('Soundproof Clinic Suite')).toBeInTheDocument()
    expect(screen.getByText('Visit our calm rooms')).toBeInTheDocument()
    expect(screen.getByText('Custom Room Caption')).toBeInTheDocument()
    expect(screen.getByText('Custom FAQ Eyebrow')).toBeInTheDocument()
    expect(screen.getByText('Custom Closing Eyebrow')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Instant Intake Booking' })).toBeInTheDocument()
  })

  it('neutralizes unsafe javascript:, data:, and protocol-relative URLs via sanitizeCmsHref', () => {
    expect(sanitizeCmsHref('javascript:alert(1)', '/safe')).toBe('/safe')
    expect(sanitizeCmsHref('JAVASCRIPT:alert(1)', '/safe')).toBe('/safe')
    expect(sanitizeCmsHref('data:text/html,<script>alert(1)</script>', '/safe')).toBe('/safe')
    expect(sanitizeCmsHref('//evil.example.com/phish', '/safe')).toBe('/safe')
    expect(sanitizeCmsHref('/psychologists', '/safe')).toBe('/psychologists')
    expect(sanitizeCmsHref('#locations', '/safe')).toBe('#locations')
    expect(sanitizeCmsHref('https://booking.attentiveid.com/', '/safe')).toBe('https://booking.attentiveid.com/')
    expect(sanitizeCmsHref('mailto:contact@attentiveid.com', '/safe')).toBe('mailto:contact@attentiveid.com')

    const content = createDefaultLandingContent()
    content.sections[0].primaryCtaUrl = 'javascript:alert(1)'
    content.sections[3].viewAllUrl = 'javascript:alert(2)'
    content.sections[5].googleActionUrl = 'data:text/html,evil'
    content.sections[6].primaryCtaUrl = '//evil.example.com'
    content.sections[8].bookingCtaUrl = 'javascript:void(0)'
    content.sections[9].branches[0].mapsUrl = 'javascript:alert(3)'
    content.sections[9].branches[0].ctaUrl = 'vbscript:msgbox(1)'

    render(
      <MemoryRouter>
        <LandingContentProvider content={content}>
          <Homepage />
        </LandingContentProvider>
      </MemoryRouter>,
    )

    const allLinks = screen.getAllByRole('link')
    for (const link of allLinks) {
      const href = link.getAttribute('href') ?? ''
      expect(href).not.toMatch(/^(javascript|data|vbscript|file):/i)
      expect(href.startsWith('//')).toBe(false)
    }

    expect(screen.getByRole('link', { name: /meet all psychologists/i })).toHaveAttribute('href', '/psychologists')
  })

  it('supports localeOverride and bidirectional Hero slide sync via LandingContentProvider', async () => {
    const user = userEvent.setup()
    const content = createDefaultLandingContent()
    const onSlideChange = vi.fn()

    render(
      <MemoryRouter>
        <LandingContentProvider
          activeHeroSlideIndex={2}
          content={content}
          localeOverride="id"
          onActiveHeroSlideChange={onSlideChange}
        >
          <Homepage />
        </LandingContentProvider>
      </MemoryRouter>,
    )

    const big10Tab = screen.getByRole('tab', { name: /big 10 \+ sesi gratis/i })
    expect(big10Tab).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('heading', { name: /kenali kepribadianmu/i })).toBeInTheDocument()

    const practiceTab = screen.getByRole('tab', { name: /praktik kami/i })
    expect(practiceTab).toHaveAttribute('data-preview-interactive', 'true')
    await user.click(practiceTab)

    expect(onSlideChange).toHaveBeenCalledWith(0, 'hero-slide-1')
  })

  it('populates SiteFooter branches from /api/content/landing on secondary routes and falls back silently on network failure', async () => {
    const content = createDefaultLandingContent()
    content.sections[9].branches = [
      {
        ...content.sections[9].branches[0],
        id: 'surabaya',
        position: 0,
        name: { id: 'Attentive Surabaya', en: 'Attentive Surabaya' },
        mapsUrl: 'https://maps.app.goo.gl/surabaya',
      },
    ]

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ landing: { content } }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
      )

    const { unmount } = render(
      <MemoryRouter initialEntries={['/psychologists']}>
        <SiteFooter />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('link', { name: /surabaya/i })).toHaveAttribute(
      'href',
      'https://maps.app.goo.gl/surabaya',
    )
    expect(fetchSpy).toHaveBeenCalledWith('/api/content/landing', expect.objectContaining({ method: 'GET' }))

    unmount()
    fetchSpy.mockRestore()
    resetPublishedLocationsCacheForTests()

    const failingFetch = vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('offline'))
    render(
      <MemoryRouter initialEntries={['/articles']}>
        <SiteFooter />
      </MemoryRouter>,
    )

    expect(screen.getByRole('link', { name: /jakarta/i })).toBeInTheDocument()
    await waitFor(() => expect(failingFetch).toHaveBeenCalledTimes(1))
    failingFetch.mockRestore()
  })
})
