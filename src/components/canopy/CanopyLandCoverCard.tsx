import { memo } from 'react';
import type { LandCoverDatum } from '../../types';
import { landCoverShare } from '../../utils/canopySeries';
import Card from '../common/Card';
import PanelHead from '../common/PanelHead';
import LandCoverDonut from './LandCoverDonut';

interface CanopyLandCoverCardProps {
    data: LandCoverDatum[];
    city: string;
}

function CanopyLandCoverCard({ data, city }: CanopyLandCoverCardProps) {
    const built = landCoverShare(data, 'Built-up');
    const tree = landCoverShare(data, 'Tree cover');
    return (
        <Card>
            <PanelHead
                level={2}
                title="Land Cover Composition"
                actions={
                    <span className="rounded-full border border-white/8 bg-white/5 px-3 py-1.5 text-[12px] text-[#999]">
                        City-wide · ESA WorldCover 2021 reference
                    </span>
                }
            />
            <LandCoverDonut data={data} />
            <p className="mt-4 flex max-w-[52ch] items-start gap-2 border-t border-white/6 pt-3 text-[12.5px] leading-relaxed text-[#999] text-pretty">
                <i
                    className="fa-solid fa-tree mt-[3px] text-[12px] text-mint"
                    aria-hidden="true"
                ></i>
                <span>
                    {built != null && tree != null
                        ? `Citywide ESA WorldCover 2021 composition: built-up ${built.toFixed(1)}% and tree cover ${tree.toFixed(1)}% across ${city}.`
                        : `Citywide ESA WorldCover 2021 composition across ${city}.`}
                </span>
            </p>
        </Card>
    );
}

export default memo(CanopyLandCoverCard);
