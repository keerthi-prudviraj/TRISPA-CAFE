import React, { useEffect, useState } from 'react';
import { MapPin, Phone, Clock, Star } from 'lucide-react';
import { useCafe } from '../context/CafeContext.tsx';
import { HERO_IMAGE } from '../data/catalog.ts';
import { SafeImage } from '../components/SystemUi.tsx';
import { fetchFeedback, saveFeedback, saveReservation } from '../lib/firestoreService.ts';
import type { FeedbackEntry } from '../types/cafe.ts';

export function StoryPage() {
  return (
    <div className="max-w-[1000px] mx-auto px-5 py-12">
      <p className="text-xs font-medium text-[#C69A55] mb-1">Five Hearts. One Brew.</p>
      <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#16382D] mb-6">
        Our Story
      </h1>
      <div className="aspect-[16/9] overflow-hidden mb-10 bg-[#EFE5D3]">
        <SafeImage src={HERO_IMAGE} alt="TRISPA CAFÉ lounge interior" className="w-full h-full object-cover" />
      </div>
      <div className="space-y-5 text-base text-[#30221B]/90 leading-relaxed max-w-3xl">
        <p>
          TRISPA CAFÉ was founded around a quiet belief: an Indian café should honor the unhurried warmth of classic Irani chai houses and South Indian tiffin rooms while delivering calm, effortless table hospitality.
        </p>
        <p>
          Every cup begins with small-lot Assam leaf dust, Chikmagalur Arabica-chicory decoction, cultured ghee, and freshly ground chutneys prepared across seven dedicated kitchen stations each morning.
        </p>
        <p>
          Whether you are stepping in for a quick brass tumbler of filter coffee before work or gathering over dosa, chaat, and rose falooda in the evening, our branches in Hyderabad and Mumbai are designed to feel warm, unhurried, and deeply familiar.
        </p>
      </div>
    </div>
  );
}

export function BranchesPage() {
  const { branches, selectedBranchId, setSelectedBranchId, user, profile, signIn, pushToast } = useCafe();
  const [partySize, setPartySize] = useState(4);
  const [reservedFor, setReservedFor] = useState('2026-12-19 19:00');
  const [saving, setSaving] = useState(false);

  const handleReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      pushToast('Please sign in to reserve a table.', 'info');
      await signIn();
      return;
    }
    setSaving(true);
    try {
      await saveReservation({
        id: `res-${Date.now()}`,
        branchId: selectedBranchId,
        customerId: user.uid,
        customerName: profile?.fullName || user.displayName || 'Guest',
        partySize,
        reservedFor,
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      pushToast('Table reservation submitted. We look forward to welcoming you.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to save reservation.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-12">
      <p className="text-xs font-medium text-[#C69A55] mb-1">Find a Lounge</p>
      <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#16382D] mb-8">
        Our Branches
      </h1>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
        {branches.map((b) => (
          <div key={b.id} className="bg-white border border-[#30221B]/12 p-6 flex flex-col">
            <p className="text-xs text-[#C69A55] font-medium mb-1">{b.city}</p>
            <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-3">{b.name}</h2>
            <div className="space-y-2 text-sm text-[#6A584E] flex-1">
              <p className="flex items-start gap-2"><MapPin className="w-4 h-4 shrink-0 mt-0.5 text-[#16382D]" />{b.address}</p>
              <p className="flex items-center gap-2"><Phone className="w-4 h-4 shrink-0 text-[#16382D]" />{b.phone}</p>
              <p className="flex items-center gap-2"><Clock className="w-4 h-4 shrink-0 text-[#16382D]" />{b.hours}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedBranchId(b.id);
                pushToast(`Selected ${b.name} for ordering.`, 'success');
              }}
              className={`mt-6 w-full py-2.5 text-xs font-medium border cursor-pointer ${
                selectedBranchId === b.id
                  ? 'bg-[#16382D] text-white border-[#16382D]'
                  : 'border-[#16382D] text-[#16382D] hover:bg-[#EFE5D3]'
              }`}
            >
              {selectedBranchId === b.id ? 'Active Branch' : 'Set as Active Branch'}
            </button>
          </div>
        ))}
      </div>

      <form onSubmit={handleReserve} className="bg-white border border-[#30221B]/12 p-8 max-w-2xl">
        <h2 className="font-display text-3xl font-semibold text-[#16382D] mb-2">Reserve a Table</h2>
        <p className="text-sm text-[#6A584E] mb-6">Hold a quiet corner for your group at any TRISPA CAFÉ branch.</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-5">
          <div>
            <label className="block text-xs font-medium text-[#6A584E] mb-1">Branch</label>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm"
            >
              {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6A584E] mb-1">Guests</label>
            <input
              type="number"
              min={1}
              max={20}
              value={partySize}
              onChange={(e) => setPartySize(Number(e.target.value))}
              className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6A584E] mb-1">Date & Time</label>
            <input
              type="text"
              value={reservedFor}
              onChange={(e) => setReservedFor(e.target.value)}
              className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm font-mono"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] cursor-pointer"
        >
          {saving ? 'Submitting...' : 'Request Reservation'}
        </button>
      </form>
    </div>
  );
}

export function ContactPage() {
  const { selectedBranch, user, profile, signIn, pushToast } = useCafe();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviews, setReviews] = useState<FeedbackEntry[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetchFeedback().then(setReviews);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comment.trim()) return;
    if (!user) {
      pushToast('Please sign in to submit feedback.', 'info');
      await signIn();
      return;
    }
    setSaving(true);
    try {
      const entry: FeedbackEntry = {
        id: `fb-${Date.now()}`,
        branchId: selectedBranch.id,
        customerId: user.uid,
        customerName: profile?.fullName || user.displayName || 'Guest',
        rating,
        comment: comment.trim(),
        createdAt: new Date().toISOString(),
      };
      await saveFeedback(entry);
      setReviews((prev) => [entry, ...prev]);
      setComment('');
      pushToast('Thank you for sharing your experience.', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to submit feedback.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-[1200px] mx-auto px-5 py-12 grid grid-cols-1 lg:grid-cols-2 gap-10">
      <div>
        <p className="text-xs font-medium text-[#C69A55] mb-1">Guest Support</p>
        <h1 className="font-display text-4xl font-semibold text-[#16382D] mb-4">Contact & Feedback</h1>
        <p className="text-sm text-[#6A584E] mb-6 leading-relaxed">
          Reach our hospitality desk for catering, reservations, allergen inquiries, or feedback regarding your visit at {selectedBranch.name}.
        </p>
        <form onSubmit={handleSubmit} className="bg-white border border-[#30221B]/12 p-6 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#6A584E] mb-2">Rating</label>
            <div className="flex gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className={`p-2 border cursor-pointer ${rating >= n ? 'border-[#C69A55] bg-[#EFE5D3] text-[#C69A55]' : 'border-[#30221B]/15 text-[#6A584E]'}`}
                  aria-label={`Rate ${n} stars`}
                >
                  <Star className="w-4 h-4 fill-current" />
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-[#6A584E] mb-1">Your Message</label>
            <textarea
              rows={4}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Tell us about your chai, service, or a request..."
              className="w-full px-3 py-2 bg-[#F7F0E3] border border-[#30221B]/20 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 bg-[#16382D] text-white text-sm font-medium hover:bg-[#0F2820] cursor-pointer"
          >
            {saving ? 'Sending...' : 'Submit Feedback'}
          </button>
        </form>
      </div>

      <div>
        <h2 className="font-display text-2xl font-semibold text-[#16382D] mb-4">Recent Guest Notes</h2>
        {reviews.length === 0 ? (
          <div className="bg-white border border-[#30221B]/10 p-8 text-sm text-[#6A584E]">
            No guest notes recorded yet. Be the first to share feedback from your visit.
          </div>
        ) : (
          <div className="space-y-4">
            {reviews.map((r) => (
              <div key={r.id} className="bg-white border border-[#30221B]/10 p-5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-sm font-semibold text-[#16382D]">{r.customerName}</span>
                  <span className="text-xs font-mono text-[#C69A55]">{r.rating} / 5</span>
                </div>
                <p className="text-sm text-[#6A584E]">{r.comment}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export function LegalPage({ type }: { type: 'privacy' | 'terms' | 'refund' }) {
  const content = {
    privacy: {
      title: 'Privacy Policy',
      body: [
        'TRISPA CAFÉ collects only the information needed to fulfill dining orders, maintain loyalty accounts, and provide receipts: your name, email address, optional phone number, and order records.',
        'Customer profile documents containing personal contact details are strictly isolated by server security rules and are accessible only to you and authorized management accounts.',
        'Card numbers and UPI PINs are never stored by TRISPA CAFÉ. You may submit an account deletion request anytime from your Account portal.',
      ],
    },
    terms: {
      title: 'Terms & Conditions',
      body: [
        'Orders placed via table QR codes are routed directly to our live kitchen stations. All menu prices, GST calculations, and coupon deductions are verified on our server before confirmation.',
        'Guests agree to provide accurate table numbers for dine-in orders. TRISPA CAFÉ reserves the right to cancel duplicate or unverified orders.',
      ],
    },
    refund: {
      title: 'Cancellation & Refund Policy',
      body: [
        'Orders in the "Order Placed" state may be cancelled directly from your Order Tracking page before kitchen preparation begins.',
        'Once food preparation starts, cancellations are handled by branch management. Verified online payment refunds follow the standard banking settlement window of 5–7 business days once approved.',
      ],
    },
  }[type];

  return (
    <div className="max-w-[800px] mx-auto px-5 py-14">
      <p className="text-xs font-medium text-[#C69A55] mb-1">TRISPA CAFÉ Policies</p>
      <h1 className="font-display text-4xl font-semibold text-[#16382D] mb-6">{content.title}</h1>
      <div className="space-y-4 text-sm text-[#30221B]/85 leading-relaxed">
        {content.body.map((p, i) => <p key={i}>{p}</p>)}
      </div>
    </div>
  );
}
