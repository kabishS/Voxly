import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, CreditCard, ShieldCheck } from 'lucide-react';
import { VOXLY_PLANS } from '../data/plans';
import { useVoxly } from '../context/VoxlyContext';
import { AppShell } from '../components/AppShell';
import { Badge, Button } from '../components/Buttons';
import { CustomPlanBuilder, clearPendingCustomPlan } from '../components/CustomPlanBuilder';

export default function Billing() {
  const [searchParams] = useSearchParams();
  const requestedUpgrade = String(searchParams.get('upgrade') || '').toLowerCase();

  const { workspace, agents, upgradePlan, showToast } = useVoxly();
  const [upgradingPlanId, setUpgradingPlanId] = useState(null);
  const [selectedPlanId, setSelectedPlanId] = useState('');

  const usedMinutes = Number(workspace.usedVoiceMinutes || 0);
  const maxMinutes = Math.max(1, Number(workspace.maxVoiceMinutes || 10));
  const minutesPct = Math.min(100, Math.round((usedMinutes / maxMinutes) * 100));

  const usedTokens = Number(workspace.usedAiTokens || 0);
  const maxTokens = Math.max(1, Number(workspace.maxAiTokens || 10000));
  const tokensPct = Math.min(100, Math.round((usedTokens / maxTokens) * 100));

  const agentCount = agents.length;
  const agentLimit = Number(workspace.agentLimit || 1);
  const agentsPct = Math.min(100, Math.round((agentCount / Math.max(1, agentLimit)) * 100));

  const embedCount = (workspace.allowedDomains || []).length;
  const embedLimit = workspace.embedLimit;

  const handleSelectPlan = async (plan) => {
    if (workspace.plan?.toLowerCase() === plan.name.toLowerCase() || upgradingPlanId) return;
    setUpgradingPlanId(plan.id);
    try {
      await upgradePlan(plan.name);
    } catch (err) {
      if (err?.message !== 'PAYMENT_CANCELLED') {
        showToast(err?.message || 'Unable to process plan upgrade', 'error');
      } else {
        showToast('Razorpay checkout cancelled');
      }
    } finally {
      setUpgradingPlanId(null);
    }
  };

  const handleContinueCustomPlan = async (customCfg) => {
    if (upgradingPlanId) return;
    setUpgradingPlanId('Custom');
    try {
      await upgradePlan('Custom', customCfg);
      clearPendingCustomPlan();
    } catch (err) {
      if (err?.message !== 'PAYMENT_CANCELLED') {
        showToast(err?.message || 'Unable to activate Custom Plan', 'error');
      } else {
        showToast('Razorpay checkout cancelled');
      }
    } finally {
      setUpgradingPlanId(null);
    }
  };

  return (
    <AppShell title="Plan & billing">
      {/* Current Plan & Usage Summary */}
      <section className="vox-card stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Active subscription &amp; usage
            </h2>
            <p className="text-body-md muted-text">
              Every workspace starts on the Free tier. Upgrade anytime via Razorpay.
            </p>
          </div>
          <Badge tone="info">{workspace.plan || 'Free'} Plan</Badge>
        </header>

        <div className="grid-4">
          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">Voice minutes</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {usedMinutes.toLocaleString()} / {maxMinutes.toLocaleString()}
            </span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${minutesPct}%` }} />
            </div>
          </div>

          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">AI tokens</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {usedTokens.toLocaleString()} / {maxTokens.toLocaleString()}
            </span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${tokensPct}%` }} />
            </div>
          </div>

          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">Voice agents</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {agentCount} / {agentLimit}
            </span>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${agentsPct}%` }} />
            </div>
          </div>

          <div className="vox-subpanel stack-xs">
            <span className="text-label-md muted-text">Knowledge base files</span>
            <span className="text-title-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
              {workspace.maxDocuments || 15} max • {embedCount} /{' '}
              {embedLimit === null || embedLimit === undefined ? 'Multiple' : embedLimit} embeds
            </span>
            <span className="text-body-sm muted-text">Files &amp; authorized domains</span>
          </div>
        </div>
      </section>

      {/* 4-Tier Pricing Plans */}
      <section className="stack-md">
        <header className="flex-between flex-wrap">
          <div className="stack-xs">
            <h2 className="text-headline-sm" style={{ color: 'var(--color-on-surface)' }}>
              Choose your Kural plan
            </h2>
            <p className="text-body-md muted-text">
              Instant plan activation after Razorpay payment verification.
            </p>
          </div>
          <span
            className="text-body-sm muted-text"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <ShieldCheck size={16} className="primary-text" aria-hidden="true" />
            Secured by Razorpay
          </span>
        </header>

        <div className="grid-4">
          {VOXLY_PLANS.map((plan) => {
            const isCurrent = workspace.plan?.toLowerCase() === plan.name.toLowerCase();
            const isRequested = requestedUpgrade === plan.name.toLowerCase() && !isCurrent;
            const isBusy = upgradingPlanId === plan.id;

            const isSelected = selectedPlanId === plan.id;

            return (
              <article
                key={plan.id}
                onClick={() => setSelectedPlanId(plan.id)}
                className={`vox-card plan-card-interactive ${isSelected ? 'is-selected' : ''}`}
                style={{
                  justifyContent: 'space-between',
                  gap: 20,
                  border: isCurrent
                    ? '2px solid var(--color-primary)'
                    : isRequested
                      ? '2px solid var(--color-primary-container)'
                      : undefined,
                }}
              >
                <div className="stack-md">
                  <div className="flex-between">
                    <h3 className="text-title-lg" style={{ color: 'var(--color-on-surface)' }}>
                      {plan.name}
                    </h3>
                    {isCurrent ? (
                      <Badge tone="success">Current</Badge>
                    ) : (
                      plan.badge && (
                        <span className="badge plan-tier-badge" data-plan-tone={plan.badgeTone}>
                          {plan.badge}
                        </span>
                      )
                    )}
                  </div>

                  <p className="text-headline-lg tabular-nums" style={{ color: 'var(--color-on-surface)' }}>
                    {plan.price}
                    <span className="text-body-md muted-text">{plan.period}</span>
                  </p>

                  <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {plan.features.map((feat) => (
                      <li
                        key={feat}
                        className="text-body-md muted-text"
                        style={{ display: 'flex', alignItems: 'center', gap: 8 }}
                      >
                        <CheckCircle2
                          size={15}
                          className="primary-text"
                          style={{ flexShrink: 0 }}
                          aria-hidden="true"
                        />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Button
                  variant={isCurrent ? 'secondary' : isSelected ? 'primary' : 'secondary'}
                  fullWidth
                  disabled={isCurrent || Boolean(upgradingPlanId)}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPlanId(plan.id);
                    handleSelectPlan(plan);
                  }}
                >
                  {!isCurrent && plan.id !== 'Free' && <CreditCard size={15} aria-hidden="true" />}
                  <span>
                    {isCurrent
                      ? 'Active plan'
                      : isBusy
                        ? 'Opening Razorpay...'
                        : plan.id === 'Free'
                          ? 'Switch to Free'
                          : `Pay ${plan.price} with Razorpay`}
                  </span>
                </Button>
              </article>
            );
          })}
        </div>

        {/* Fifth Plan: Custom Plan – Build Your Own Plan */}
        <CustomPlanBuilder
          initialConfig={workspace.customPlanConfig}
          isCurrentPlan={workspace.plan?.toLowerCase() === 'custom'}
          highlighted={requestedUpgrade === 'custom'}
          busy={upgradingPlanId === 'Custom'}
          ctaLabel="Continue with Custom Plan"
          onContinue={handleContinueCustomPlan}
        />
      </section>
    </AppShell>
  );
}
