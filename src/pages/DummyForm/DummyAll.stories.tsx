import { useState } from 'react'
import type { Meta, StoryObj } from '@storybook/react-vite'
import { Button } from '../../components/Button'
import { Input } from '../../components/Input'
import { Textarea } from '../../components/Textarea'
import { Tabs } from '../../components/Tabs'
import { Tag } from '../../components/Tag'
import { Avatar } from '../../components/Avatar'
import { Switch } from '../../components/Switch'
import { TooltipBubble } from '../../components/Tooltip'
import { Icon } from '../../icons'

// Temporary page for testing the Figma capture: every component the plugin turns into a DS component. Delete when done.
const meta = { title: 'Temp/Dummy all components', parameters: { layout: 'fullscreen' } } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const section = { display: 'flex', flexDirection: 'column', gap: 12, padding: 16, border: '1px solid #e5e7eb', borderRadius: 8 } as const
const row = { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } as const

function Page() {
  const [a, setA] = useState('all')
  const [b, setB] = useState('day')
  return (
    <div style={{ padding: 24, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, alignItems: 'start', background: '#fff' }}>
      <div style={section}>
        <Tabs variant="outlined" value={a} onChange={setA} aria-label="Outlined" tabs={[{ value: 'all', label: 'All', count: '24' }, { value: 'open', label: 'Open', count: '8' }, { value: 'closed', label: 'Closed' }, { value: 'spam', label: 'Spam', disabled: true }]} />
        <Tabs variant="filled" value={b} onChange={setB} aria-label="Filled" tabs={[{ value: 'day', label: 'Day' }, { value: 'week', label: 'Week' }, { value: 'month', label: 'Month' }]} />
      </div>

      <div style={section}>
        <div style={row}>
          <Button variant="primary">Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="primary" iconLeft={<Icon name="whatsapp" size={16} />}>WhatsApp</Button>
          <Button variant="secondary" iconRight={<Icon name="chevrondown" size={16} />}>Options</Button>
          <Button variant="primary" disabled>Disabled</Button>
        </div>
      </div>

      <div style={section}>
        <Input label="Full name" required placeholder="Enter your name" />
        <Input label="Work email" type="email" defaultValue="vinay@example.com" helperText="We will send a confirmation here" />
        <Input label="Disabled" placeholder="Not editable" disabled />
        <Textarea label="Message" placeholder="How can we help?" maxLength={500} showCount />
      </div>

      <div style={section}>
        <div style={row}>
          <Tag>Default</Tag>
          <Tag iconLeft={<Icon name="tag" size={14} />}>With icon</Tag>
          <Tag onRemove={() => {}}>Removable</Tag>
          <Tag color="green">Green</Tag>
          <Tag color="red">Red</Tag>
          <Tag color="yellow">Yellow</Tag>
          <Tag color="violet">Violet</Tag>
          <Tag color="purple">Purple</Tag>
          <Tag color="orange">Orange</Tag>
        </div>
        <div style={row}>
          <Avatar initial="V" title="Vinay" />
          <Avatar initial="A" title="Anita" showStatus />
          <Avatar initial="R" title="Ravi" showStatus status="offline" />
          <Avatar initial="S" size="small" title="Sara" />
          <Avatar initial="M" size="large" title="Meera" />
          <Avatar initial="K" color="orange" title="Kiran" />
        </div>
        <div style={row}>
          <Switch label="Notifications" defaultChecked />
          <Switch label="Auto-assign" />
          <Switch label="Locked" disabled />
          <Switch size="large" defaultChecked label="Large" />
        </div>
        <div style={row}>
          <TooltipBubble>Copy link</TooltipBubble>
          <TooltipBubble>A longer tooltip with more words</TooltipBubble>
        </div>
      </div>
    </div>
  )
}

export const All: Story = { render: () => <Page /> }
