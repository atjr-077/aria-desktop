import { useEffect, useState } from 'react';

interface ActionFeedbackProps {
  result: {
    success: boolean;
    message: string;
    action?: string;
  } | null;
}

export default function ActionFeedback({ result }: ActionFeedbackProps) {
  const [visible, setVisible] = useState(false);
  const [current, setCurrent] = useState(result);

  useEffect(() => {
    if (!result) return;
    setCurrent(result);
    setVisible(true);
    const timer = setTimeout(() => setVisible(false), 3500);
    return () => clearTimeout(timer);
  }, [result]);

  if (!visible || !current) return null;

  const icon = current.success
    ? current.message.includes('⏰') ? '⏰' : '✓'
    : '✗';

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '6px',
        padding: '4px 12px',
        borderRadius: '999px',
        fontSize: '12px',
        fontWeight: 500,
        marginTop: '6px',
        opacity: visible ? 1 : 0,
        transform: visible ? 'translateY(0)' : 'translateY(4px)',
        transition: 'opacity 0.3s ease, transform 0.3s ease',
        background: current.success
          ? 'rgba(100, 200, 255, 0.12)'
          : 'rgba(255, 100, 100, 0.12)',
        border: `1px solid ${current.success ? 'rgba(100,200,255,0.25)' : 'rgba(255,100,100,0.25)'}`,
        color: current.success ? '#7ecfff' : '#ff8080',
        maxWidth: '90%',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      <span>{icon}</span>
      <span>{current.message}</span>
    </div>
  );
}
