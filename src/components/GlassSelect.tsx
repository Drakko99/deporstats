import * as Select from '@radix-ui/react-select';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export default function GlassSelect({ label, value, options, onChange, placeholder }: Props) {
  return <Select.Root value={value} onValueChange={onChange}>
    <Select.Trigger className="glass-select" aria-label={label}>
      <Select.Value placeholder={placeholder}/><Select.Icon asChild><ChevronDown size={16}/></Select.Icon>
    </Select.Trigger>
    <Select.Portal>
      <Select.Content className="glass-options" position="popper" sideOffset={7} collisionPadding={12}>
        <Select.ScrollUpButton className="options-scroll"><ChevronUp size={15}/></Select.ScrollUpButton>
        <Select.Viewport className="options-viewport">
          {options.map(option => <Select.Item key={option.value} value={option.value} className="glass-option">
            <Select.ItemText>{option.label}</Select.ItemText><Select.ItemIndicator><Check size={16}/></Select.ItemIndicator>
          </Select.Item>)}
        </Select.Viewport>
        <Select.ScrollDownButton className="options-scroll"><ChevronDown size={15}/></Select.ScrollDownButton>
      </Select.Content>
    </Select.Portal>
  </Select.Root>;
}
