import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../../components/Button'
import { Input } from '../../components/Input'
import { Textarea } from '../../components/Textarea'
import { Icon } from '../../icons'

// Temporary page for testing the Figma capture. Delete when done.
const meta = { title: 'Temp/Dummy form', parameters: { layout: 'padded' } } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

export const Form: Story = {
  render: () => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: 360 }}>
      <Input label="Full name" required placeholder="Enter your name" />
      <Input label="Work email" type="email" placeholder="name@company.com" helperText="We will send a confirmation here" />
      <Input label="Phone" placeholder="+91 98765 43210" />
      <Input label="Company" placeholder="Company name" />
      <Input label="Team" placeholder="Select a team" suffix={<Icon name="chevrondown" size={16} />} readOnly />
      <Textarea label="Message" placeholder="How can we help?" maxLength={500} showCount />
      <div style={{ display: 'flex', gap: 8 }}>
        <Button variant="primary">Submit</Button>
        <Button variant="secondary">Cancel</Button>
      </div>
    </div>
  ),
}
