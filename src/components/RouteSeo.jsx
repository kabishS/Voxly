import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const SITE_ORIGIN = 'https://kural.company';
const DEFAULT_KEYWORDS =
  'Kural, kural company, kural.company, Kural AI, Kural Voice, Kural Voice Agent, free voice agent, free AI voice agent, free chatbot, free chat bot, free AI chatbot, voice agent, voice agent provider, AI voice agent, Tamil AI voice agent, Tamil website chatbot, no-code AI voice agent, PDF to AI chatbot, AI voice agent for business, 24/7 AI customer support, chatbot provider, chat bot provider, AI customer support, website voice widget';

const ROUTE_SEO = {
  '/': {
    title: 'Kural — AI Voice Agent & Chatbot Provider | Kural Voice Support',
    description:
      'Kural (kural.company) is a free AI voice agent and free chatbot provider for business, plus a Tamil website chatbot. Turn any PDF to AI chatbot or upload CSVs, Excel sheets, and URLs for 24/7 AI customer support.',
    keywords: DEFAULT_KEYWORDS,
    robots: 'index, follow',
  },
  '/auth': {
    title: 'Sign Up & Log In — Kural Voice Agent & Chatbot Platform',
    description:
      'Create your Kural workspace or log in to manage AI voice agents, knowledge bases, and website chat widgets.',
    keywords: 'Kural login, Kural sign up, Kural Voice Agent, AI chatbot provider',
    robots: 'index, follow',
  },
  '/dashboard': {
    title: 'Dashboard — Kural AI Voice Agent Platform',
    description: 'Monitor voice minutes, AI token usage, and active Kural voice agents.',
    robots: 'noindex, nofollow',
  },
  '/knowledge-base': {
    title: 'Knowledge Base — Kural AI Voice Agent Platform',
    description: 'Upload PDFs, CSVs, Excel spreadsheets, website URLs, and text feeds for your Kural voice agent.',
    robots: 'noindex, nofollow',
  },
  '/voice-agents': {
    title: 'AI Voice Agents — Kural',
    description: 'Create, configure, and manage your Kural AI voice and chat agents.',
    robots: 'noindex, nofollow',
  },
  '/voice-studio': {
    title: 'AI Voice Studio — Kural',
    description: 'Customize neural voice settings, AI behavior, colors, logo, and widget launcher icon.',
    robots: 'noindex, nofollow',
  },
  '/embed': {
    title: 'Embed & Install — Kural Voice Widget',
    description: 'Copy your one-line embed script to add the Kural Voice Agent and chatbot to any website.',
    robots: 'noindex, nofollow',
  },
  '/analytics': {
    title: 'Analytics — Kural AI Voice Agent Platform',
    description: 'Inspect call volume, resolution rates, latency, and visitor-AI transcripts.',
    robots: 'noindex, nofollow',
  },
  '/billing': {
    title: 'Plan & Billing — Kural',
    description: 'Manage your Kural subscription plan, custom plan builder, and Razorpay billing.',
    robots: 'noindex, nofollow',
  },
  '/settings': {
    title: 'Settings — Kural',
    description: 'Manage workspace profile, agent API keys, webhooks, and privacy settings.',
    robots: 'noindex, nofollow',
  },
};

function upsertMeta(attrName, attrValue, content) {
  let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(href) {
  let el = document.head.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', 'canonical');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

export function RouteSeo() {
  const { pathname } = useLocation();

  useEffect(() => {
    const meta = ROUTE_SEO[pathname] || ROUTE_SEO['/'];
    const canonicalUrl = `${SITE_ORIGIN}${pathname === '/' ? '/' : pathname}`;

    document.title = meta.title;
    upsertMeta('name', 'description', meta.description);
    upsertMeta('name', 'keywords', meta.keywords || DEFAULT_KEYWORDS);
    upsertMeta('name', 'robots', meta.robots || 'index, follow');
    upsertCanonical(canonicalUrl);

    upsertMeta('property', 'og:title', meta.title);
    upsertMeta('property', 'og:description', meta.description);
    upsertMeta('property', 'og:url', canonicalUrl);
    upsertMeta('property', 'og:image', `${SITE_ORIGIN}/kural-og.png`);
    upsertMeta('name', 'twitter:title', meta.title);
    upsertMeta('name', 'twitter:description', meta.description);
    upsertMeta('name', 'twitter:image', `${SITE_ORIGIN}/kural-og.png`);
  }, [pathname]);

  return null;
}
