import { parseAnswerBlocks, parseInline } from '../../utils/answerFormat';

function Inline({ text }: { text: string }) {
    return (
        <>
            {parseInline(text).map((token, index) => {
                if (token.type === 'bold') {
                    return (
                        <strong key={index} className="font-semibold text-white">
                            {token.text}
                        </strong>
                    );
                }
                if (token.type === 'code') {
                    return (
                        <code
                            key={index}
                            className="rounded bg-white/[.07] px-1 py-0.5 font-mono text-[12px] text-[#ddd]"
                        >
                            {token.text}
                        </code>
                    );
                }
                return <span key={index}>{token.text}</span>;
            })}
        </>
    );
}

export default function FormattedAnswer({ text }: { text: string }) {
    const blocks = parseAnswerBlocks(text);
    return (
        <div className="text-[13.5px] leading-[1.65] text-[#d4d4d4]">
            {blocks.map((block, index) =>
                block.type === 'list' ? (
                    <ul key={index} className="my-2 list-disc space-y-1 pl-5">
                        {block.items.map((item, itemIndex) => (
                            <li key={itemIndex}>
                                <Inline text={item} />
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p key={index} className="mb-2 whitespace-pre-wrap last:mb-0">
                        <Inline text={block.text} />
                    </p>
                ),
            )}
        </div>
    );
}
