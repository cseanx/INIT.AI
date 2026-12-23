import { createContext, useContext } from 'react';

/**
 * Shell controls the Heat Map needs while it shares the standard app shell:
 * - the rail can be hidden completely from the map's fullscreen button
 * - the mobile drawer trigger lives inside the atlas topbar on small screens
 */
export interface AtlasShellControls {
    railHidden: boolean;
    toggleRailHidden: () => void;
    openMobileNav: () => void;
}

const noop = () => {};

export const AtlasShellContext = createContext<AtlasShellControls>({
    railHidden: false,
    toggleRailHidden: noop,
    openMobileNav: noop,
});

export function useAtlasShell(): AtlasShellControls {
    return useContext(AtlasShellContext);
}
