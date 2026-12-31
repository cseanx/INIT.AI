import type { ReactNode } from 'react';
import type { WalletReadiness } from '../../hooks/useWalletReadiness';
import { useStellarNetwork } from '../../services/stellar/NetworkContext';
import { useStellarWallet } from '../../services/stellar/WalletContext';

type StepState = 'done' | 'todo' | 'busy' | 'unsure';

const ICONS: Record<StepState, string> = {
    done: 'fa-circle-check text-mint',
    todo: 'fa-circle-exclamation text-[#ffb03a]',
    busy: 'fa-spinner fa-spin text-[#999]',
    unsure: 'fa-circle-question text-[#999]',
};

const STATE_LABELS: Record<StepState, string> = {
    done: 'Done',
    todo: 'Needs action',
    busy: 'Checking',
    unsure: 'Not checked',
};

const ACTION_CLASSES =
    'inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/12 bg-white/[.06] px-3 text-[12px] font-semibold text-white transition hover:bg-white/12 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-[36px]';

function Step({
    state,
    title,
    detail,
    children,
}: {
    state: StepState;
    title: string;
    detail: string;
    children?: ReactNode;
}) {
    return (
        <li className="flex items-start gap-2.5">
            <i className={`fa-solid ${ICONS[state]} mt-[3px] w-[14px] text-center text-[13px]`} aria-hidden="true"></i>
            <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold text-white">
                    {title}
                    <span className="sr-only">: {STATE_LABELS[state]}</span>
                </p>
                <p className="break-words text-[12px] leading-relaxed text-[#aaa]">{detail}</p>
                {children ? <div className="mt-1.5">{children}</div> : null}
            </div>
        </li>
    );
}

/** Setup steps before signing. Collapses to one line once nothing is left to do. */
export default function WalletChecklist({ readiness }: { readiness: WalletReadiness }) {
    const wallet = useStellarWallet();
    const { config } = useStellarNetwork();
    const { address, networkCheck, funding, fundingError, adding, addFunds, recheck } = readiness;
    const short = address ? `${address.slice(0, 4)}…${address.slice(-4)}` : '';

    if (address && funding === 'funded' && (networkCheck === 'ok' || networkCheck === 'unchecked')) {
        return (
            <p role="status" className="flex items-start gap-2 text-[12.5px] leading-relaxed text-mint">
                <i className="fa-solid fa-circle-check mt-[3px] text-[13px]" aria-hidden="true"></i>
                <span>
                    Ready to sign with <span className="font-mono" title={address}>{short}</span> on{' '}
                    {config.label}.
                </span>
            </p>
        );
    }

    return (
        <ol aria-label="Before you can sign" className="flex flex-col gap-3 rounded-[14px] border border-white/10 bg-white/[.03] p-[12px_14px]">
            <Step
                state={address ? 'done' : wallet.connecting ? 'busy' : 'todo'}
                title="Connect a wallet"
                detail={address ? short : 'Your wallet is your digital signature. It proves you recorded this report.'}
            >
                {address ? null : (
                    <>
                        <button type="button" className={ACTION_CLASSES} disabled={wallet.connecting} onClick={() => void wallet.connect()}>
                            {wallet.connecting ? 'Connecting…' : 'Set up wallet'}
                        </button>
                        {wallet.error ? (
                            <p role="alert" className="mt-1.5 text-[12px] text-[#ff7a94]">{wallet.error}</p>
                        ) : null}
                    </>
                )}
            </Step>

            {address ? (
                <>
                    <Step
                        state={
                            networkCheck === 'ok' ? 'done' : networkCheck === 'wrong' ? 'todo' : networkCheck === 'checking' ? 'busy' : 'unsure'
                        }
                        title={`Use ${config.label}`}
                        detail={
                            networkCheck === 'wrong'
                                ? `Open your wallet and switch its network to ${config.label}.`
                                : networkCheck === 'unchecked'
                                  ? `Make sure your wallet is set to ${config.label}.`
                                  : config.isMainnet
                                    ? 'The live Stellar network.'
                                    : 'The free practice network.'
                        }
                    >
                        {networkCheck === 'wrong' ? (
                            <button type="button" className={ACTION_CLASSES} onClick={recheck}>Check again</button>
                        ) : null}
                    </Step>

                    <Step
                        state={
                            funding === 'funded' ? 'done' : funding === 'unfunded' ? 'todo' : funding === 'checking' ? 'busy' : 'unsure'
                        }
                        title="Fund your account"
                        detail={
                            funding === 'funded'
                                ? 'Funds available for the network fee.'
                                : funding === 'checking'
                                  ? 'Checking your balance…'
                                  : funding === 'unknown'
                                    ? 'Could not check your balance. You can still try to sign.'
                                    : config.isMainnet
                                      ? 'Send a small amount of XLM to your wallet to cover the network fee.'
                                      : 'Signing has a small network fee. Test funds are free and have no money value.'
                        }
                    >
                        {funding === 'unfunded' && !config.isMainnet ? (
                            <button type="button" className={ACTION_CLASSES} disabled={adding} onClick={addFunds}>
                                {adding ? (
                                    <><i className="fa-solid fa-spinner fa-spin" aria-hidden="true"></i> Adding funds…</>
                                ) : (
                                    'Get free test funds'
                                )}
                            </button>
                        ) : funding === 'unknown' || funding === 'unfunded' ? (
                            <button type="button" className={ACTION_CLASSES} onClick={recheck}>Check again</button>
                        ) : null}
                        {fundingError ? (
                            <p role="alert" className="mt-1.5 text-[12px] text-[#ff7a94]">{fundingError}</p>
                        ) : null}
                    </Step>
                </>
            ) : null}
        </ol>
    );
}
