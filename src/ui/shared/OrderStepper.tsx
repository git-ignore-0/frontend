// Figma Stepper 8:708, read only: CSA purchase and produce delivery.
import { VisuallyHidden } from "@mantine/core";
import { CheckIcon } from "./icons";
import classes from "./OrderStepper.module.css";

export type OrderStepperProps = {
  labels: [string, string, string, string];
  /** The current or stopped step; ignored when `done`. */
  activeStep: 0 | 1 | 2 | 3;
  status: "active" | "done" | "stopped";
  /** Read by screen readers after the label of a finished or stopped step. */
  statusLabels: { done: string; stopped: string };
};

type StepStatus = "done" | "current" | "upcoming" | "stopped";

export function OrderStepper({ labels, activeStep, status, statusLabels }: OrderStepperProps) {
  const statusOf = (index: number): StepStatus => {
    if (status === "done" || index < activeStep) return "done";
    if (index > activeStep) return "upcoming";
    return status === "stopped" ? "stopped" : "current";
  };

  return (
    // `list-style: none` drops the list semantics in Safari; the role keeps them.
    <ol className={classes.root} data-state={status} role="list">
      {labels.map((label, index) => {
        const step = statusOf(index);
        const spoken = step === "done" || step === "stopped" ? statusLabels[step] : null;
        return (
          <li
            key={index}
            className={classes.step}
            data-status={step}
            aria-current={step === "current" ? "step" : undefined}
          >
            {/* The list already numbers the steps, so the drawing is hidden. */}
            <span className={classes.track} aria-hidden="true">
              <span className={classes.connector} data-reached={step !== "upcoming"} />
              <span className={classes.indicator}>
                {step === "done" ? <CheckIcon size={14} strokeWidth={2.4} /> : index + 1}
              </span>
              <span className={classes.connector} data-reached={step === "done"} />
            </span>
            <span className={classes.label}>{label}</span>
            {spoken ? <VisuallyHidden component="span">{spoken}</VisuallyHidden> : null}
          </li>
        );
      })}
    </ol>
  );
}
