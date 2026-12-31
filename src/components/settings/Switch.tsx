interface SwitchProps {
    id?: string;
    checked?: boolean;
    onChange?: (checked: boolean) => void;
    labelledBy?: string;
    describedBy?: string;
    disabled?: boolean;
}

export default function Switch({
    id,
    checked = false,
    onChange,
    labelledBy,
    describedBy,
    disabled = false,
}: SwitchProps) {
    return (
        <label
            className={`switch relative inline-flex h-11 w-[46px] shrink-0 cursor-pointer items-center justify-center ${
                disabled ? 'cursor-not-allowed opacity-60' : ''
            }`}
        >
            <input
                id={id}
                type="checkbox"
                role="switch"
                aria-labelledby={labelledBy}
                aria-describedby={describedBy}
                checked={onChange ? checked : undefined}
                defaultChecked={onChange ? undefined : checked}
                onChange={onChange ? (e) => onChange(e.target.checked) : undefined}
                disabled={disabled}
                className="absolute h-0 w-0 opacity-0"
            />
            <span className="slider absolute left-0 right-0 top-1/2 h-[26px] -translate-y-1/2 rounded-full border border-white/10 bg-white/12 transition duration-200"></span>
        </label>
    );
}
