'use client';

import { motion } from 'framer-motion';
import { tw, utils } from '@/config/design-system';

export default function ColorPage() {
  // Rainbow colors + black for 4x4 grid (16 colors total)
  const colors = [
    '#FF0000', // Red
    '#FF4500', // Orange Red
    '#FF8C00', // Dark Orange
    '#FFD700', // Gold
    '#ADFF2F', // Green Yellow
    '#00FF00', // Lime
    '#00FF7F', // Spring Green
    '#00FFFF', // Cyan
    '#0080FF', // Deep Sky Blue
    '#0000FF', // Blue
    '#4169E1', // Royal Blue
    '#8A2BE2', // Blue Violet
    '#9400D3', // Violet
    '#FF00FF', // Magenta
    '#FF1493', // Deep Pink
    '#000000', // Black
  ];

  return (
    <div className={utils.cn("min-h-screen p-6", tw.bg.primary)}>
      <div className="max-w-4xl mx-auto">
        {/* Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-8"
        >
          <h1 className={utils.cn("text-4xl font-bold mb-4", tw.text.primary)}>
            Color Palette
          </h1>
          <p className={utils.cn("text-lg", tw.text.secondary)}>
            A 4x4 grid showcasing rainbow colors and black
          </p>
        </motion.div>

        {/* Color Grid */}
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="grid grid-cols-4 gap-1 max-w-2xl mx-auto"
        >
          {colors.map((color, index) => (
            <motion.div
              key={index}
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ 
                duration: 0.5, 
                delay: 0.1 * index,
                type: "spring",
                stiffness: 300,
                damping: 20
              }}
              whileHover={{ 
                scale: 1.05,
                transition: { duration: 0.2 }
              }}
              className="aspect-square border border-white/30 rounded-lg overflow-hidden cursor-pointer group relative"
              style={{ backgroundColor: color }}
            >
              {/* Color info overlay */}
              <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                <div className="text-center">
                  <p className="text-white text-xs font-mono font-bold mb-1">
                    {color.toUpperCase()}
                  </p>
                  <p className="text-white/80 text-xs">
                    {index + 1}
                  </p>
                </div>
              </div>
            </motion.div>
          ))}
        </motion.div>

        {/* Color Information */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.5 }}
          className={utils.cn("mt-12 p-6 rounded-2xl", tw.bg.card, tw.border.primary)}
        >
          <h2 className={utils.cn("text-2xl font-semibold mb-4", tw.text.primary)}>
            Color Details
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {colors.map((color, index) => (
              <div
                key={index}
                className={utils.cn("p-3 rounded-lg", tw.bg.nested, tw.border.primary)}
              >
                <div
                  className="w-full h-8 rounded mb-2 border border-white/20"
                  style={{ backgroundColor: color }}
                />
                <p className={utils.cn("text-sm font-mono", tw.text.primary)}>
                  {color}
                </p>
                <p className={utils.cn("text-xs", tw.text.tertiary)}>
                  Color {index + 1}
                </p>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Usage Instructions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.7 }}
          className={utils.cn("mt-8 p-6 rounded-2xl", tw.bg.card, tw.border.primary)}
        >
          <h3 className={utils.cn("text-xl font-semibold mb-3", tw.text.primary)}>
            Usage
          </h3>
          <ul className={utils.cn("space-y-2 text-sm", tw.text.secondary)}>
            <li>• Hover over any color square to see its hex code</li>
            <li>• Colors are arranged in rainbow spectrum order</li>
            <li>• Black is included as the final color</li>
            <li>• Each color has a thin white border for definition</li>
          </ul>
        </motion.div>
      </div>
    </div>
  );
} 