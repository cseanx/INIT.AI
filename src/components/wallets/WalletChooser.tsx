/* ==========================
   WALLET CHOOSER
   Asks the one question a newcomer can answer - "do you have a wallet?" -
   instead of listing wallet brands. A native modal <dialog> keeps it above
   any dialog that opened it and holds focus inside.
========================== */

import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

/** 'new' opens the browser wallet; 'existing' shows the full wallet list. */
export type WalletChoice = 'new' | 'existing';

const OPTION_CLASSES =
    'flex w-full cursor-pointer items-start gap-3 rounded-[14px] border p-[14px] text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent';

export default function WalletChooser({
    onChoose,
}: {
    onChoose: (choice: WalletChoice | null) => void;
}) {
    const ref = useRef<HTMLDialogElement>(null);

    useEffect(() => {
        const dialog = ref.current;
        if (!dialog || dialog.open) return;
        const previous = document.activeElement as HTMLElement | null;
        dialog.showModal();
        return () => {
            dialog.close();
            previous?.focus();
        };
    }, []);

    return createPortal(
        <dialog
            ref={ref}
            aria-labelledby="wallet-chooser-title"
            aria-describedby="wallet-chooser-lead"
            onCancel={(event) => {
                event.preventDefault();
                onChoose(null);
            }}
            // Keep Escape and Tab from reaching a dialog underneath this one.
            onKeyDown={(event) => event.stopPropagation()}
            onClick={(event) => {
                if (event.target === event.currentTarget) onChoose(null);
            }}
            className="keep-dark m-auto max-h-[calc(100dvh-2rem)] w-[min(440px,calc(100%-2rem))] overflow-y-auto rounded-[18px] border border-white/10 bg-[#101010] p-0 text-white shadow-[0_24px_60px_rgba(0,0,0,.6)] backdrop:bg-black/70"
        >
            <div className="p-[22px]">
                <h2 id="wallet-chooser-title" className="text-[16px] font-semibold">
                    Set up your signature
                </h2>
                <p id="wallet-chooser-lead" className="mt-1 text-[13px] leading-relaxed text-[#bbb]">
                    A wallet is your digital signature. It proves who recorded a report.
                </p>

                <div className="mt-4 flex flex-col gap-2.5">
                    <button
                        type="button"
                        onClick={() => onChoose('new')}
                        className={`${OPTION_CLASSES} border-mint/35 bg-mint/[.07] hover:bg-mint/[.12]`}
                    >
                        <i className="fa-solid fa-user-plus mt-[3px] w-[18px] text-center text-[14px] text-mint" aria-hidden="true"></i>
                        <span className="min-w-0">
                            <span className="flex flex-wrap items-center gap-2 text-[13.5px] font-semibold text-white">
                                I don&apos;t have a wallet
                                <span className="rounded-full border border-mint/30 bg-mint/10 px-2 py-px text-[11px] text-mint">
                                    Recommended
                                </span>
                            </span>
                            <span className="mt-1 block text-[12px] leading-relaxed text-[#bbb]">
                                Create one with Albedo in a pop-up window. Nothing to install.
                            </span>
                        </span>
                    </button>
                    <button
                        type="button"
                        onClick={() => onChoose('existing')}
                        className={`${OPTION_CLASSES} border-white/10 bg-white/[.04] hover:bg-white/[.08]`}
                    >
                        <i className="fa-solid fa-wallet mt-[3px] w-[18px] text-center text-[14px] text-accent" aria-hidden="true"></i>
                        <span className="min-w-0">
                            <span className="block text-[13.5px] font-semibold text-white">
                                I already have one
                            </span>
                            <span className="mt-1 block text-[12px] leading-relaxed text-[#bbb]">
                                Freighter, xBull, LOBSTR and other Stellar wallets.
                            </span>
                        </span>
                    </button>
                </div>

                <p className="mt-3 text-[12px] leading-relaxed text-[#999]">
                    A new wallet gives you a recovery phrase. Save it somewhere private: nobody,
                    including INIT.AI, can reset it for you.
                </p>

                <div className="mt-4 flex justify-end">
                    <button
                        type="button"
                        onClick={() => onChoose(null)}
                        className="min-h-[44px] cursor-pointer rounded-[14px] border border-white/12 bg-white/[.04] px-5 text-[13px] font-semibold text-[#ccc] transition hover:bg-white/10 hover:text-white"
                    >
                        Cancel
                    </button>
                </div>
            </div>
        </dialog>,
        document.body,
    );
}
