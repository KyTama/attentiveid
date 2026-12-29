import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useNavigate } from 'react-router-dom'
import { BOOKING_TEXT, type BookingLang } from '@/features/booking/booking-i18n'
import { BookingSent } from '@/features/booking/components/BookingForm'
import { BrandPanel } from '@/features/booking/components/BrandPanel'
import { readBooking } from '@/features/booking/done'
import { reportBookingFunnelStep } from '@/features/tracking/booking-funnel'
import { reportBookingToGoogle } from '@/features/tracking/google-tag'

/**
 * Shown after a booking is sent, at its own address so ads can count it. Opened without a sent booking (a typed address, a
 * shared link) it goes back to the booking page and loads no Google tag, so it is not counted.
 */
export function BookingThankYouPage() {
  const { i18n } = useTranslation()
  const navigate = useNavigate()
  const lang: BookingLang = i18n.language?.startsWith('en') ? 'en' : 'id'
  const [done] = useState(readBooking)

  useEffect(() => {
    if (!done) return
    document.title = lang === 'en' ? 'Booking received | Attentive.id' : 'Booking diterima | Attentive.id'
  }, [done, lang])

  useEffect(() => {
    if (done) {
      reportBookingFunnelStep(7)
      void reportBookingToGoogle(done.bookingCode)
    }
  }, [done])

  if (!done) return <Navigate replace to="/booking" />
  return (
    <div className="min-h-screen bg-[#f5efe4] grid grid-cols-1 lg:grid-cols-[minmax(285px,35%)_minmax(0,1fr)]">
      <BrandPanel lang={lang} />
      <main className="min-w-0 px-4 sm:px-7 pb-16 pt-6 lg:pt-9">
        <div className="max-w-[780px] mx-auto overflow-hidden rounded-3xl bg-white shadow-sm">
          <BookingSent bookingCode={done.bookingCode} onReset={() => navigate('/booking')} t={BOOKING_TEXT[lang]} waUrl={done.waUrl} />
        </div>
      </main>
    </div>
  )
}
