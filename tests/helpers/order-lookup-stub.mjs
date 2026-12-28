/**
 * Stands in for the lookup page of src/ui in tests that read a tree without a DOM: the screen's
 * props, on plain elements. The real form is covered in order-lookup-form.test.mjs.
 */
export function orderLookupStub({ jsx }) {
  return {
    ORDER_REFERENCE_ID: "guestOrderReference",
    GuestPage: ({ rootRef, children }) => jsx("main", { ref: rootRef, children }),
    GuestCard: ({ children }) => jsx("section", { children }),
    OrderLookupForm: (props) =>
      jsx("form", {
        ref: props.formRef,
        onSubmit: () => props.onSubmit(),
        children: [
          jsx("input", {
            id: "guestOrderReference",
            value: props.reference,
            disabled: props.busy,
            onChange: ({ target }) => props.onReferenceChange(props.formatReference(target.value)),
          }),
          jsx("input", {
            id: "guestOrderPhone",
            state: props.phone,
            disabled: props.busy,
            onChange: props.onPhoneChange,
          }),
          jsx("Button", {
            type: "submit",
            loading: props.busy,
            disabled: !props.ready,
            children: props.labels.submit,
          }),
          props.error && jsx("p", { role: "alert", children: props.error }),
        ],
      }),
  };
}
