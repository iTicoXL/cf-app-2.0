import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import {
  categories,
  totalExpenses,
  formatCurrency,
} from '../transactions/demo';

export function ExpenseChart() {
  const size = 190;
  const strokeWidth = 22;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;

  const offsets = [0];
  for (const category of categories) {
    offsets.push(
      offsets[offsets.length - 1] +
        (category.value / totalExpenses) * circumference,
    );
  }

  return (
    <View style={styles.chartContainer}>
      <View style={styles.chart}>
        <Svg width={size} height={size}>
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="#28364A"
            strokeWidth={strokeWidth}
            fill="none"
          />

          {categories.map((category, index) => {
            const segmentLength =
              (category.value / totalExpenses) * circumference;

            const offset = offsets[index];

            return (
              <Circle
                key={category.name}
                cx={size / 2}
                cy={size / 2}
                r={radius}
                stroke={category.color}
                strokeWidth={strokeWidth}
                fill="none"
                strokeDasharray={`${segmentLength} ${circumference - segmentLength}`}
                strokeDashoffset={circumference / 4 - offset}
              />
            );
          })}
        </Svg>

        {categories.map((category, index) => {
          const currentAngle = (offsets[index] / circumference) * 360;
          const percentage = (category.value / totalExpenses) * 100;
          const segmentAngle = (category.value / totalExpenses) * 360;
          const middleAngle = currentAngle + segmentAngle / 2;

          const angle = (middleAngle - 90) * (Math.PI / 180);
          const labelRadius = radius;

          const left = size / 2 + labelRadius * Math.cos(angle) - 18;
          const top = size / 2 + labelRadius * Math.sin(angle) - 8;

          return (
            <Text
              key={category.name}
              style={[
                styles.chartPercentage,
                {
                  left,
                  top,
                },
              ]}
            >
              {percentage.toFixed(0)}%
            </Text>
          );
        })}

        <View style={styles.chartCenter}>
          <Text style={styles.chartCenterLabel}>Total de despesas</Text>
          <Text style={styles.chartCenterValue}>
            {formatCurrency(totalExpenses)}
          </Text>
        </View>
      </View>

      <View style={styles.legend}>
        {categories.map((category) => {
          const percentage = (category.value / totalExpenses) * 100;

          return (
            <View key={category.name} style={styles.legendItem}>
              <View style={styles.legendLeft}>
                <View
                  style={[
                    styles.legendDot,
                    { backgroundColor: category.color },
                  ]}
                />
                <Text style={styles.legendName}>{category.name}</Text>
              </View>

              <View style={styles.legendRight}>
                <Text style={styles.legendValue}>
                  {formatCurrency(category.value)}
                </Text>
                <Text style={styles.legendPercentage}>
                  {percentage.toFixed(1).replace('.', ',')}%
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chartContainer: {
    alignItems: 'center',
  },
  chart: {
    width: 190,
    height: 190,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  chartCenter: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chartCenterLabel: {
    color: '#93A4BB',
    fontSize: 11,
  },
  chartCenterValue: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 5,
  },
  legend: {
    width: '100%',
    gap: 15,
  },
  legendItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  legendLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    flex: 1,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendName: {
    color: '#D5DFED',
    fontSize: 13,
  },
  legendRight: {
    alignItems: 'flex-end',
  },
  legendValue: {
    color: '#F0F4FA',
    fontSize: 13,
    fontWeight: '600',
  },
  legendPercentage: {
    color: '#8495AC',
    fontSize: 11,
    marginTop: 3,
  },
  chartPercentage: {
    position: 'absolute',
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: 'bold',
    width: 36,
    textAlign: 'center',
  },
});
