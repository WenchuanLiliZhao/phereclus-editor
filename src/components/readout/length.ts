/* Length.

   A length as a readout prints it, to two places. */

export function px(n: number) {
    return `${(Math.round(n * 100) / 100).toFixed(2)}px`;
}
