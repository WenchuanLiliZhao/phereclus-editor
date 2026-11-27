/* Read.

   Turns a compiled sheet into the variables a page lists.
   The page reads its sheet, so the rows are the variables the sheet writes. */

/* One variable, as the sheet writes it. */

export type Declaration = {
    name: string;
    value: string;
};

/* The regions a sheet sets.

   The document alone, then a light region, then a dark region.
   A rule inside an at-rule is not one of these regions, and it is left out. */

export type Sheet = {
    root: Declaration[];
    light: Declaration[];
    dark: Declaration[];
};

/* The variables of one region. */

function declarations(body: string): Declaration[] {
    const found: Declaration[] = [];
    for (const part of body.split(";")) {
        const match = part.match(/^\s*(--[A-Za-z0-9-]+)\s*:\s*([\s\S]+?)\s*$/);
        if (match) found.push({ name: match[1], value: match[2].replace(/\s+/g, " ") });
    }
    return found;
}

/* The value of one variable in a region. */

export function value(list: Declaration[], name: string): string | undefined {
    return list.find((item) => item.name === name)?.value;
}

/* The sheet.

   A walk over the compiled sheet. An at-rule is passed over with what it holds. */

export function readSheet(css: string): Sheet {
    const sheet: Sheet = { root: [], light: [], dark: [] };
    let cursor = 0;

    const skipGaps = () => {
        for (;;) {
            while (cursor < css.length && /\s/.test(css[cursor])) cursor += 1;
            if (!css.startsWith("/*", cursor)) return;
            const end = css.indexOf("*/", cursor + 2);
            cursor = end === -1 ? css.length : end + 2;
        }
    };

    const block = (): string => {
        let depth = 0;
        const start = cursor + 1;
        for (; cursor < css.length; cursor += 1) {
            if (css.startsWith("/*", cursor)) {
                const end = css.indexOf("*/", cursor + 2);
                cursor = end === -1 ? css.length - 1 : end + 1;
                continue;
            }
            if (css[cursor] === "{") depth += 1;
            else if (css[cursor] === "}") {
                depth -= 1;
                if (depth === 0) {
                    const body = css.slice(start, cursor);
                    cursor += 1;
                    return body;
                }
            }
        }
        return css.slice(start);
    };

    while (cursor < css.length) {
        skipGaps();
        if (cursor >= css.length) break;
        if (css[cursor] === "}") {
            cursor += 1;
            continue;
        }
        const headStart = cursor;
        while (cursor < css.length && css[cursor] !== "{" && css[cursor] !== "}") cursor += 1;
        if (css[cursor] !== "{") break;
        const head = css.slice(headStart, cursor).trim();
        const body = block();
        if (head.startsWith("@")) continue;
        const selector = head.replace(/\s+/g, "");
        const found = declarations(body);
        if (selector === ":root") sheet.root.push(...found);
        else if (selector === ":root,.light" || selector === ".light") sheet.light.push(...found);
        else if (selector === ".dark") sheet.dark.push(...found);
    }

    return sheet;
}
