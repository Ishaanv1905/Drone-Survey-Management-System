import { createDroneSchema, toFieldErrors } from "@drone-survey/shared";
import { useState } from "react";
import { Button } from "../../components/ui/Button";
import { Dialog } from "../../components/ui/Dialog";
import { TextField } from "../../components/ui/Field";
import { useCreateDrone } from "../../lib/queries";

const optionalNumber = (text) => (text.trim() === "" ? undefined : Number(text));

export function AddDroneDialog({ onClose }) {
  const create = useCreateDrone();
  const [form, setForm] = useState({
    name: "",
    batteryPercent: "100",
    latitude: "",
    longitude: "",
  });
  const [errors, setErrors] = useState({});

  const field = (name) => ({
    value: form[name],
    error: errors[name],
    onChange: (e) => {
      setForm({ ...form, [name]: e.target.value });
      setErrors({ ...errors, [name]: undefined });
    },
  });

  const submit = (event) => {
    event.preventDefault();
    const result = createDroneSchema.safeParse({
      name: form.name,
      batteryPercent: optionalNumber(form.batteryPercent),
      latitude: optionalNumber(form.latitude),
      longitude: optionalNumber(form.longitude),
    });
    if (!result.success) return setErrors(toFieldErrors(result.error));

    create.mutate(result.data, {
      onSuccess: onClose,
      onError: (err) => setErrors({ form: err.message }),
    });
  };

  return (
    <Dialog title="Add a drone" onClose={onClose}>
      <form noValidate onSubmit={submit} className="space-y-4">
        <TextField label="Drone name" {...field("name")} />
        <TextField
          label="Battery (%)"
          type="number"
          min="0"
          max="100"
          {...field("batteryPercent")}
        />
        <div className="grid grid-cols-2 gap-4">
          <TextField
            label="Latitude"
            type="number"
            step="any"
            required={false}
            hint="For example 12.9716"
            {...field("latitude")}
          />
          <TextField
            label="Longitude"
            type="number"
            step="any"
            required={false}
            hint="For example 77.5946"
            {...field("longitude")}
          />
        </div>
        {errors.form && (
          <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-900">
            {errors.form}
          </p>
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={create.isPending}>
            Add drone
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
