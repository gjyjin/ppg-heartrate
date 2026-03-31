import { ReactNode } from 'react';

interface SimpleCardProps {
  title: string;
  value: number | string;
  icon?: ReactNode;
}

export default function SimpleCard({ title, value, icon }: SimpleCardProps) {
  return (
    <div className="border rounded-lg p-2 shadow-sm w-full bg-white text-center">
      <div className="flex items-center justify-center gap-2 mb-1">
        {icon && <span className="text-red-600">{icon}</span>}
      <h4 className="text-xm font-semibold text-gray-700">{title}</h4>
      </div>
      <p className="text-gray-600">Value: {value}</p>
    </div>
  );
}
