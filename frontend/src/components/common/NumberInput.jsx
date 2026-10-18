import { forwardRef } from 'react';
import Input from './Input';

/**
 * Faqat raqam (butun, manfiy emas) kiritiladigan maydon. `type="number"` ishlatilmaydi: u 'e', '+', '-' ni qabul qiladi,
 * g'ildirak bilan qiymatni o'zgartiradi va ekran o'quvchilarda noqulay. Qiymat — STRING (bo'sh = ''), `onChange(value)`
 * faqat raqamlarni qoldiradi. Diapazon (`min`/`max`) haqida `hint` da yozing; tekshiruv chaqiruvchida.
 */
const NumberInput = forwardRef(function NumberInput({ value, onChange, maxDigits = 4, ...rest }, ref) {
  return (
    <Input
      ref={ref}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      autoComplete="off"
      value={value}
      onChange={(e) => onChange?.(e.target.value.replace(/\D/g, '').slice(0, maxDigits))}
      {...rest}
    />
  );
});

export default NumberInput;
