const STEP_LABEL = /^(\d+)\./;

/**
 * Makes the step numbers of a rendered diagram clickable: the `autonumber`
 * circles of a sequence diagram and flowchart nodes whose label starts with
 * `3.`. Steps for which `hasData` is true get the `step-has-data` class.
 */
export const bindStepLinks = (
  svg: SVGSVGElement,
  hasData: (step: string) => boolean,
  onStep: (step: string) => void
): void => {
  const bind = (element: Element, step: string) => {
    element.classList.add('step-link');
    element.classList.toggle('step-has-data', hasData(step));
    element.addEventListener('click', () => {
      for (const selected of svg.querySelectorAll('.step-selected')) {
        selected.classList.remove('step-selected');
      }
      element.classList.add('step-selected');
      onStep(step);
    });
  };
  for (const number of svg.querySelectorAll('text.sequenceNumber')) {
    bind(number, number.textContent?.trim() ?? '');
  }
  for (const node of svg.querySelectorAll('g.node')) {
    const step = STEP_LABEL.exec(node.textContent?.trim() ?? '')?.[1];
    if (step) {
      bind(node, step);
    }
  }
};
