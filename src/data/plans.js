/**
 * Voxly Subscription Plans (INR / Razorpay)
 */
export const VOXLY_PLANS = [
  {
    id: 'Free',
    name: 'Free',
    price: '₹0',
    period: '/month',
    badge: 'Free Tier',
    badgeTone: 'slate',
    featured: false,
    ctaLabel: 'Start Free',
    features: [
      '1 Voice Agent',
      '10,000 AI tokens',
      '10 voice minutes',
      '1 website embed',
    ],
  },
  {
    id: 'Starter',
    name: 'Starter',
    price: '₹499',
    period: '/month',
    badge: 'Essential',
    badgeTone: 'teal',
    featured: false,
    ctaLabel: 'Upgrade to Starter',
    features: [
      '1 Voice Agent',
      '1 lakh AI tokens',
      '60 voice minutes',
      '1 website embed',
    ],
  },
  {
    id: 'Growth',
    name: 'Growth',
    price: '₹1,499',
    period: '/month',
    badge: 'Popular',
    badgeTone: 'cobalt',
    featured: true,
    ctaLabel: 'Upgrade to Growth',
    features: [
      '3 Voice Agents',
      '3 lakh AI tokens',
      '300 voice minutes',
      '3 website embeds',
    ],
  },
  {
    id: 'Business',
    name: 'Business',
    price: '₹2,999',
    period: '/month',
    badge: 'Best Value',
    badgeTone: 'amber',
    featured: false,
    ctaLabel: 'Upgrade to Business',
    features: [
      '10 Voice Agents',
      '10 lakh AI tokens',
      '1,000 voice minutes',
      'Multiple website embeds',
    ],
  },
];
